#!/usr/bin/env bash
# Worktree зоны (SPEC §7.1, 60 §60.18): одна команда — одна процедура для всех 12 зон.
#   scripts/qa/zone.sh setup  <zone> [--from <ref>]  worktree .wt/<zone> на ветке zone/<zone> от contracts-v1 (или ref)
#   scripts/qa/zone.sh build  <zone>                 сборка профиля zone (audit · open · 2026-11-01) → .builds/<zone>
#   scripts/qa/zone.sh serve  <zone>                 h2.mjs на порту зоны (zones.json) ← .builds/<zone> (только готовая)
#   scripts/qa/zone.sh dev    <zone>                 astro dev на порту зоны − 100
#   scripts/qa/zone.sh accept <zone>                 сдача: verify --zone (check, unit, zone-guard, сборка, budget,
#                                                    LH эталонов D98, overflow 320/360) → строка в docs/zones/<zone>.md
# Изоляция: свои site/.cache/{astro,vite,br}, OUT_DIR и порт; общие с main только для чтения — node_modules, мастера
# медиа и видео (симлинки, sparse-checkout их не кладёт), кропы и плейсхолдеры (имя от содержимого, запись атомарная).
# build и accept собирают в .builds/<zone>.next и подменяют .builds/<zone> переименованием: Astro чистит outDir, и минуты
# каталог был неполон — serve, shot и копии ревьюеров читали полусборку (ревью qa r2 P2-17).
set -euo pipefail
export PATH=/opt/homebrew/opt/node@24/bin:$PATH

CMD=${1:-}
Z=${2:-}
[[ -n $CMD && -n $Z ]] || { sed -n '2,8p' "$0"; exit 2; }
# корень main: общий .git всех worktree
ROOT=$(cd "$(git -C "$(dirname "$0")" rev-parse --path-format=absolute --git-common-dir)/.." && pwd)
WT=$ROOT/.wt/$Z
OUT=$ROOT/.builds/$Z
node -e "const z=require('$ROOT/site/scripts/zones.json'); if(!z['$Z']||typeof z['$Z']!=='object') process.exit(1)" ||
  { echo "zone.sh: нет зоны «$Z» в scripts/zones.json"; exit 2; }
PORT=$(node -e "console.log(require('$ROOT/site/scripts/zones.json')['$Z'].port)")
need_wt() { [[ -d $WT/site ]] || { echo "zone.sh: нет $WT — сначала setup"; exit 1; }; }
# замок зоны для build/accept (ревью core r1 spec): два прогона одной зоны пишут в один OUT_DIR и dist-report —
# второй ждёт первого; замок мёртвого процесса снимается
zone_lock() {
  local d=$ROOT/.builds/$Z.lock p
  until mkdir "$d" 2>/dev/null; do
    p=$(cat "$d/pid" 2>/dev/null)
    if [[ -n $p ]] && ! kill -0 "$p" 2>/dev/null; then rm -rf "$d"; continue; fi
    echo "zone.sh: идёт другой прогон зоны $Z (pid ${p:-?}) — жду"
    sleep 15
  done
  echo $$ >"$d/pid"
  trap 'rm -rf "'"$d"'" "'"$NEXT"'"' EXIT INT TERM
}
NEXT=$OUT.next
# готовая сборка .next → .builds/<zone>: два rename (окно — миллисекунды), без index.html — старая остаётся
publish() {
  [[ -f $NEXT/index.html ]] || { echo "zone.sh: в $NEXT нет index.html — $OUT не тронут"; return 1; }
  rm -rf "$OUT.old"
  [[ -e $OUT ]] && mv "$OUT" "$OUT.old"
  mv "$NEXT" "$OUT"
  rm -rf "$OUT.old"
}
# мастера медиа — симлинком на main, а манифест и scripts/media — из ветки: отставшая ветка падала бы на prebuild
# ложной подсказкой «LFS-указатель?» (ревью core r2 spec) — проверяем до сборки
media_fresh() {
  [[ $Z == media ]] && return 0
  git -C "$WT" diff --quiet main -- site/src/data/media-manifest.json site/scripts/media ||
    { echo "zone.sh: ветка zone/$Z отстала от main по media (media-manifest.json, scripts/media) — git -C $WT merge main"; exit 1; }
}

case $CMD in
  setup)
    FROM=contracts-v1
    [[ ${3:-} == --from && -n ${4:-} ]] && FROM=$4
    [[ -e $WT ]] && { echo "zone.sh: $WT уже есть"; exit 1; }
    git -C "$ROOT" rev-parse -q --verify "$FROM^{commit}" >/dev/null || { echo "zone.sh: нет $FROM (тег contracts-v1 ставит ядро)"; exit 1; }
    [[ $(git -C "$ROOT" config --get extensions.worktreeConfig) == true ]] ||
      { echo "zone.sh: git config extensions.worktreeConfig true (иначе sparse-checkout и excludesFile попадут в общий конфиг)"; exit 1; }
    git lfs version >/dev/null 2>&1 || { echo "zone.sh: нет git-lfs (D95) — brew install git-lfs && git lfs install"; exit 1; }
    GIT_LFS_SKIP_SMUDGE=1 git -C "$ROOT" worktree add "$WT" -b "zone/$Z" "$FROM"
    if [[ $Z == media ]]; then
      git -C "$WT" lfs pull
    else
      git -C "$WT" sparse-checkout set --no-cone '/*' '!/site/src/assets/media/' '!/site/public/video/'
      # пути вне шаблона видны через симлинк на main: без этого git снимает skip-worktree, status показывает их
      # удалёнными (beyond a symbolic link), и merge с авто-stash падает (после merge media в main)
      git -C "$WT" config --worktree sparse.expectFilesOutsideOfPatterns true
      mkdir -p "$ROOT/site/src/assets/media" "$ROOT/site/public/video"
      ln -s "$ROOT/site/src/assets/media" "$WT/site/src/assets/media"
      ln -s "$ROOT/site/public/video" "$WT/site/public/video"
      # и флаг skip-worktree явно (просьба оркестратора 10.11): иначе merge main после синка media даёт 179 «D»
      git -C "$WT" ls-files -z -- site/src/assets/media site/public/video | git -C "$WT" update-index -z --skip-worktree --stdin
    fi
    mkdir -p "$WT/site/.cache" "$ROOT/site/.cache/media-crops" "$ROOT/site/.cache/media-ph"
    ln -s "$ROOT/site/.cache/media-crops" "$WT/site/.cache/media-crops"
    ln -s "$ROOT/site/.cache/media-ph" "$WT/site/.cache/media-ph"
    ln -s "$ROOT/site/node_modules" "$WT/site/node_modules"
    [[ -d $ROOT/site/.cache/astro ]] && cp -cR "$ROOT/site/.cache/astro" "$WT/site/.cache/astro"
    [[ -f $ROOT/site/scripts/qa/key.pem ]] && cp "$ROOT/site/scripts/qa/"{key,cert}.pem "$WT/site/scripts/qa/"
    # media держит настоящие мастера (LFS) и кропы — исключения симлинков ей не нужны (просьба content)
    [[ $Z == media ]] || git -C "$WT" config --worktree core.excludesFile "$ROOT/site/scripts/qa/zone.exclude"
    echo "zone.sh: $WT (zone/$Z от $FROM) · порт $PORT, astro dev $((PORT - 100)) · сборка → $OUT"
    ;;
  build)
    need_wt
    media_fresh
    zone_lock
    cd "$WT/site"
    rm -rf "$NEXT"
    OKOEM_ROOT=$ROOT OUT_DIR=$NEXT PUBLIC_SITE_ENV=audit INDEXING_MODE=open LEGEND_EPOCH=2026-11-01 PUBLIC_YM_ID= npm run build
    publish
    ;;
  serve)
    need_wt
    [[ -f $OUT/index.html ]] || { echo "zone.sh: нет готовой сборки $OUT (index.html) — сначала build"; exit 1; }
    cd "$WT/site"
    exec node scripts/qa/h2.mjs "$OUT" "$PORT" --mode open
    ;;
  dev)
    need_wt
    cd "$WT/site"
    # lock dev-сервера Astro 7 лежит в общем node_modules (симлинк на main): без --ignore-lock второй astro dev видит
    # чужой сервер и выходит; останавливать — Ctrl-C своего процесса, не `astro dev stop` (гасит записанный в lock)
    OKOEM_ROOT=$ROOT DEV_PORT=$((PORT - 100)) exec npm run dev -- --ignore-lock
    ;;
  accept)
    need_wt
    media_fresh
    zone_lock
    cd "$WT/site"
    rm -rf "$NEXT"
    set +e
    OKOEM_ROOT=$ROOT OUT_DIR=$NEXT node scripts/verify.mjs --zone "$Z" --port "$PORT"
    CODE=$?
    set -e
    # сборка прогона — в .builds/<zone> и при красном гейте (она свежее прежней); упавшая сборка прежнюю не трогает
    publish || true
    DOC=$WT/docs/zones/$Z.md
    SHA=$(git -C "$WT" rev-parse --short HEAD)
    [[ -f $DOC ]] || printf '# Зона %s\n' "$Z" >"$DOC"
    printf '\n- accept %s · `%s` · verify --zone %s: %s (dist-report/verify.md)\n' "$(TZ=Europe/Moscow date '+%F %H:%M')" "$SHA" "$Z" \
      "$([[ $CODE == 0 ]] && echo '✅ зелёный' || echo '❌ красный')" >>"$DOC"
    exit $CODE
    ;;
  *)
    sed -n '2,8p' "$0"
    exit 2
    ;;
esac
