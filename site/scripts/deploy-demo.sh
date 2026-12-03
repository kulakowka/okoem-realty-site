#!/usr/bin/env bash
# Деплой демо (60 §60.17, ядро §6.9, D72, D106, D123) — только после «ок» Антона в чате: без OKOEM_DEPLOY_APPROVED=yes падает.
#   scripts/deploy-demo.sh             публичное демо: INDEXING_MODE=open (D106), эпоха — seo/epoch.lock (D7), не старше
#                                      7 дней и до старта presale (seo/epoch.mjs --deploy), иначе — сначала re-anchor
#   scripts/deploy-demo.sh --closed    демо в closed: эпоха — сегодня по МСК (staging)
#   scripts/deploy-demo.sh --preview   preview-канал rc на 7 дней — всегда closed
# Гейты D72 на собранном dist (verify --dist); красный — загрузки нет. Lock URL не пишется (seo-lock --write — фаза 2, D79).
set -euo pipefail
[[ "${OKOEM_DEPLOY_APPROVED:-}" == "yes" ]] || { echo "Нет «ок» Антона (OKOEM_DEPLOY_APPROVED=yes)"; exit 1; }
[[ -z "${PUBLIC_YM_ID:-}" ]] || { echo "В demo PUBLIC_YM_ID пуст (D42, D84)"; exit 1; }
cd "$(dirname "$0")/.."
export PATH=/opt/homebrew/opt/node@24/bin:$PATH

PREVIEW=0
MODE=open
SKIP_OVERFLOW=0
for a in "$@"; do
  case $a in
    --preview) PREVIEW=1 ;;
    --closed) MODE=closed ;;
    # overflow-360 по 843 URL идёт 6+ ч; пропуск — только если он зелёный на том же коде (dist-report/logs/overflow-360.log)
    --skip-overflow) SKIP_OVERFLOW=1 ;;
    *) echo "deploy-demo: неизвестный флаг $a"; exit 2 ;;
  esac
done
((PREVIEW)) && MODE=closed # preview — всегда closed (зеркало не индексируем, D101)

GATES=html-validate,budget,seo-assert,lint-ads,lint-content,feeds-assert,link-graph,overflow-360
((SKIP_OVERFLOW)) && { GATES=${GATES%,overflow-360}; echo "deploy-demo: overflow-360 пропущен (--skip-overflow)"; }
if [[ $MODE == open ]]; then
  [[ -f seo/epoch.lock ]] || { echo "deploy-demo: open — эпоха только из seo/epoch.lock (D7): коммит «re-anchor» с published-urls.lock"; exit 1; }
  EPOCH="$(tr -d '[:space:]' <seo/epoch.lock)"
  # страж (ревью r1 business P1-1): эпоха не старше 7 дней и ни один старт продаж presale на ней не наступил — иначе
  # «цены на 1 ноября» в декабре и ВЛ «Продажи открыты» без квартир; команда re-anchor — в сообщении
  node scripts/seo/epoch.mjs --deploy
  GATES="$GATES,url-lock"
else
  EPOCH="$(TZ=Europe/Moscow date +%F)"
fi

export PUBLIC_SITE_ENV=demo PUBLIC_SITE_URL=https://okoem.demo.antonkulakov.com INDEXING_MODE=$MODE OUT_DIR=dist \
  LEGEND_EPOCH="$EPOCH" PUBLIC_FORM_PROVIDER=stub PUBLIC_HERO_VIDEO=click PUBLIC_YM_ID= PUBLIC_DEMO_AUTHOR_URL=https://antonkulakov.com/
npm ci
npm run build
node scripts/verify.mjs --dist dist --mode "$MODE" --only "$GATES,lh:T01,lh:T08"
node scripts/firebase-config.mjs --mode "$MODE" --public dist --out firebase.json

FB="npx -y firebase-tools@15.34.2"
if ((PREVIEW)); then
  URL=$($FB hosting:channel:deploy rc --expires 7d --project antonkulakov --json |
    node -e 'let s="";process.stdin.on("data",(d)=>(s+=d)).on("end",()=>console.log(Object.values(JSON.parse(s).result)[0].url))')
else
  $FB deploy --only hosting --project antonkulakov
  URL=https://okoem.demo.antonkulakov.com
fi
if [[ -f scripts/qa/smoke.mjs ]]; then
  node scripts/qa/smoke.mjs "$URL" --mode "$MODE"
else
  echo "deploy-demo: scripts/qa/smoke.mjs ещё нет (qa, фаза 1) — проверьте $URL руками"
fi
