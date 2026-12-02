#!/usr/bin/env bash
# Шрифты (D40, 30 §30.4.1, 60 §60.10; порт build-fonts.sh «Сажени»). Источник — google/fonts по FONTS_COMMIT (OFL).
#   public/fonts/onest-400-600.<sha8>.woff2   Onest VF, wght 400–600; латиница, кириллица, ₽ № ≈ ≤ ≥ − × ²   ≤ 24,0 КБ
#   public/fonts/ss4-48-400-cyr.<sha8>.woff2  Source Serif 4, opsz 48 / wght 400, SS4_CYR                  ≤ 13,5 КБ
#   public/fonts/ss4-48-400-lat.<sha8>.woff2  то же, SS4_LAT (U+0041–007E, 2018–2019)                      ≤ 9,0 КБ
#   src/assets/fonts/{onest-500,onest-600,ss4-48-400}.ttf — статические TTF тех же подмножеств для resvg и fontkit (D77)
#   src/assets/fonts/fonts.json — пути woff2 для preload (Head.astro), src/styles/fonts.css — @font-face и фолбэки.
# Пороги — tokens.json `fonts.budget`; Onest выше порога → без U+2122, U+2030, U+2039–203A. Курсива нет.
# Требуется Python с fonttools и brotli: realty-site/.venv или PYTHON=…
#
# Запуск: npm run fonts   (из каталога site/)
set -euo pipefail

FONTS_COMMIT="${FONTS_COMMIT:-2fe1e8c6b137fb13041a7cfca6fdcd8a910ea4dc}"
SITE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PUB="$SITE_DIR/public/fonts"
TTF="$SITE_DIR/src/assets/fonts"
CSS="$SITE_DIR/src/styles/fonts.css"
PY="${PYTHON:-}"
if [[ -z "$PY" ]]; then
  if [[ -x "$SITE_DIR/../.venv/bin/python" ]]; then PY="$SITE_DIR/../.venv/bin/python"; else PY="python3"; fi
fi
"$PY" -I -c "import fontTools, brotli" 2>/dev/null || { echo "Нужен Python с fonttools и brotli (pip install fonttools brotli)"; exit 1; }

RAW="https://raw.githubusercontent.com/google/fonts/$FONTS_COMMIT/ofl"
# Скачанные файлы — данные: отдельная пустая временная папка, удаляется по выходу
TMP="$(mktemp -d "${TMPDIR:-/tmp}/okoem-fonts.XXXXXX")"
trap 'rm -rf "$TMP"' EXIT

ONEST="U+0020-007E,U+00A0-00BB,U+00D7,U+0401,U+0410-044F,U+0451,U+2009-2014,U+2018-201E,U+2022,U+2026,U+202F,U+2030,U+2039-203A,U+20BD,U+2116,U+2122,U+2190-2193,U+2197,U+2212,U+2248,U+2264-2265"
ONEST_LEAN="U+0020-007E,U+00A0-00BB,U+00D7,U+0401,U+0410-044F,U+0451,U+2009-2014,U+2018-201E,U+2022,U+2026,U+202F,U+20BD,U+2116,U+2190-2193,U+2197,U+2212,U+2248,U+2264-2265"
SS4_CYR="U+0020-0040,U+00A0,U+00AB,U+00B2,U+00B7,U+00BB,U+0401,U+0410-044F,U+0451,U+2011,U+2013-2014,U+201C-201E,U+2026,U+202F,U+20BD,U+2116"
SS4_LAT="U+0041-007E,U+2018-2019"
FEATURES="kern,calt,tnum,lnum,case,locl,ccmp,mark,mkmk"
# SS4 — витрина на русском: без locl (болгарские и сербские формы) и calt — иначе cyr 15,1 КБ при пороге 13,5
SS4_FEATURES="kern,tnum,lnum,case,ccmp,mark,mkmk"
budget() { node -e "process.stdout.write(String(require('$SITE_DIR/src/data/tokens.json').fonts.budget['$1']))"; }

echo "→ google/fonts@${FONTS_COMMIT:0:8}"
curl -fsSL -o "$TMP/onest.ttf" "$RAW/onest/Onest%5Bwght%5D.ttf"
curl -fsSL -o "$TMP/ss4.ttf" "$RAW/sourceserif4/SourceSerif4%5Bopsz,wght%5D.ttf"
curl -fsSL -o "$TMP/OFL-onest.txt" "$RAW/onest/OFL.txt"
curl -fsSL -o "$TMP/OFL-ss4.txt" "$RAW/sourceserif4/OFL.txt"

echo "→ инстансы"
"$PY" -I -m fontTools.varLib.instancer "$TMP/onest.ttf" wght=400:600 -q -o "$TMP/onest-vf.ttf"
"$PY" -I -m fontTools.varLib.instancer "$TMP/onest.ttf" wght=500 -q -o "$TMP/onest-500.ttf"
"$PY" -I -m fontTools.varLib.instancer "$TMP/onest.ttf" wght=600 -q -o "$TMP/onest-600.ttf"
"$PY" -I -m fontTools.varLib.instancer "$TMP/ss4.ttf" opsz=48 wght=400 -q -o "$TMP/ss4-48.ttf"

# $1 — вход, $2 — выход, $3 — набор, $4 — woff2|ttf, $5 — фичи (по умолчанию $FEATURES)
subset() {
  local flavor=()
  [[ "$4" == woff2 ]] && flavor=(--flavor=woff2)
  "$PY" -I -m fontTools.subset "$1" --unicodes="$3" --layout-features="${5:-$FEATURES}" ${flavor[@]+"${flavor[@]}"} \
    --no-hinting --desubroutinize --output-file="$2"
}
# В Onest нет U+2010/U+2011, а типограф ставит неразрывный дефис («2‑комнатная»): ссылка cmap на глиф дефиса
alias_hyphen() {
  "$PY" -I -c "
import sys
from fontTools.ttLib import TTFont
f = TTFont(sys.argv[1])
hy = f.getBestCmap().get(0x2D)
changed = False
for t in f['cmap'].tables:
    if t.isUnicode() and hy:
        for u in (0x2010, 0x2011):
            if u not in t.cmap: t.cmap[u] = hy; changed = True
if changed: f.save(sys.argv[1])
" "$1"
}
# ₽ ё « » — № U+00A0 U+202F U+2011 обязаны быть в cmap (у SS4-lat — только латиница)
require() {
  "$PY" -I -c "
import sys
from fontTools.ttLib import TTFont
cmap = TTFont(sys.argv[1]).getBestCmap()
need = [int(x, 16) for x in sys.argv[2].split(',')]
missing = [hex(c) for c in need if c not in cmap]
if missing: sys.exit('нет глифов ' + ', '.join(missing) + ' в ' + sys.argv[1])
" "$1" "$2"
}
kb() { node -e "process.stdout.write((require('fs').statSync('$1').size / 1024).toFixed(1))"; }
over() { node -e "process.exit(require('fs').statSync('$1').size / 1024 > $2 ? 0 : 1)"; }

echo "→ сабсеты"
subset "$TMP/onest-vf.ttf" "$TMP/onest.woff2" "$ONEST" woff2
if over "$TMP/onest.woff2" "$(budget onest)"; then
  echo "  Onest $(kb "$TMP/onest.woff2") КБ > $(budget onest) — без ™ ‰ ‹ ›"
  ONEST="$ONEST_LEAN"
  subset "$TMP/onest-vf.ttf" "$TMP/onest.woff2" "$ONEST" woff2
fi
subset "$TMP/ss4-48.ttf" "$TMP/ss4-cyr.woff2" "$SS4_CYR" woff2 "$SS4_FEATURES"
subset "$TMP/ss4-48.ttf" "$TMP/ss4-lat.woff2" "$SS4_LAT" woff2 "$SS4_FEATURES"
mkdir -p "$TTF"
subset "$TMP/onest-500.ttf" "$TTF/onest-500.ttf" "$ONEST" ttf
subset "$TMP/onest-600.ttf" "$TTF/onest-600.ttf" "$ONEST" ttf
subset "$TMP/ss4-48.ttf" "$TTF/ss4-48-400.ttf" "$SS4_CYR,$SS4_LAT" ttf "$SS4_FEATURES"
for f in "$TMP/onest.woff2" "$TMP/ss4-cyr.woff2" "$TTF/onest-500.ttf" "$TTF/onest-600.ttf" "$TTF/ss4-48-400.ttf"; do alias_hyphen "$f"; done
BASIC="20BD,0451,00AB,00BB,2014,2116,00A0,202F,2011"
for f in "$TMP/onest.woff2" "$TMP/ss4-cyr.woff2" "$TTF/onest-500.ttf" "$TTF/onest-600.ttf" "$TTF/ss4-48-400.ttf"; do require "$f" "$BASIC"; done
require "$TMP/ss4-lat.woff2" "0041,007A"

for pair in "onest:$TMP/onest.woff2" "ss4Cyr:$TMP/ss4-cyr.woff2" "ss4Lat:$TMP/ss4-lat.woff2"; do
  key="${pair%%:*}"; file="${pair#*:}"
  if over "$file" "$(budget "$key")"; then echo "✗ $key: $(kb "$file") КБ > $(budget "$key") КБ (tokens.json fonts.budget)"; exit 1; fi
done

echo "→ public/fonts"
mkdir -p "$PUB"
rm -f "$PUB"/*.woff2
name() { echo "$1.$(shasum -a 256 "$2" | cut -c1-8).woff2"; }
N_ONEST="$(name onest-400-600 "$TMP/onest.woff2")"
N_CYR="$(name ss4-48-400-cyr "$TMP/ss4-cyr.woff2")"
N_LAT="$(name ss4-48-400-lat "$TMP/ss4-lat.woff2")"
cp "$TMP/onest.woff2" "$PUB/$N_ONEST"
cp "$TMP/ss4-cyr.woff2" "$PUB/$N_CYR"
cp "$TMP/ss4-lat.woff2" "$PUB/$N_LAT"
{
  echo "Onest — SIL Open Font License 1.1"; echo; cat "$TMP/OFL-onest.txt"; echo; echo
  echo "Source Serif 4 — SIL Open Font License 1.1"; echo; cat "$TMP/OFL-ss4.txt"
} > "$PUB/OFL.txt"
cp "$PUB/OFL.txt" "$TTF/OFL.txt"

cat > "$TTF/fonts.json" <<JSON
{ "commit": "$FONTS_COMMIT", "onest": "/fonts/$N_ONEST", "ss4Cyr": "/fonts/$N_CYR", "ss4Lat": "/fonts/$N_LAT" }
JSON

cat > "$CSS" <<CSSEOF
/* generated by scripts/build-fonts.sh — google/fonts@${FONTS_COMMIT:0:8}. @font-face вне слоёв (60 §60.10). */
@font-face{font-family:"Onest";src:url("/fonts/$N_ONEST") format("woff2");font-weight:400 600;font-style:normal;font-display:swap}
@font-face{font-family:"SS4";src:url("/fonts/$N_CYR") format("woff2");font-weight:400;font-style:normal;font-display:swap;unicode-range:$SS4_CYR}
@font-face{font-family:"SS4";src:url("/fonts/$N_LAT") format("woff2");font-weight:400;font-style:normal;font-display:swap;unicode-range:$SS4_LAT}
/* Разряды U+202F (ревью r1 desktop № 8): в Onest 0,11 em, в SS4 0,125 em — цифры «22849820 ₽» читались слитно. Тот же файл, только U+202F, глиф шире до ≈ 0,2 em; вертикальные метрики — как у шрифта (override ÷ size-adjust), строка не растёт */
@font-face{font-family:"Onest";src:url("/fonts/$N_ONEST") format("woff2");font-weight:400 600;font-style:normal;font-display:swap;unicode-range:U+202F;size-adjust:182%;ascent-override:53.3%;descent-override:16.8%;line-gap-override:0%}
@font-face{font-family:"SS4";src:url("/fonts/$N_CYR") format("woff2");font-weight:400;font-style:normal;font-display:swap;unicode-range:U+202F;size-adjust:160%;ascent-override:64.8%;descent-override:20.9%;line-gap-override:0%}
/* Фолбэки с метриками по кириллице сайта (ревью r1 perf-a11y P1-2): Onest/Arial 101,5 % (400), 104 % (500–600) — по CLS загрузки под троттлингом, Roboto — 102 %; SS4/Georgia 93,4 %, Times 102,8 %, Noto Serif 86,1 % */
@font-face{font-family:"Onest Fallback";src:local("Arial"),local("ArialMT"),local("Liberation Sans"),local("Arimo");size-adjust:101.5%;ascent-override:95.6%;descent-override:30.0%;line-gap-override:0%}
@font-face{font-family:"Onest Fallback";font-weight:500 600;src:local("Arial"),local("ArialMT"),local("Liberation Sans"),local("Arimo");size-adjust:104%;ascent-override:93.3%;descent-override:29.3%;line-gap-override:0%}
@font-face{font-family:"Onest Fallback R";src:local("Roboto"),local("Roboto-Regular");size-adjust:102%;ascent-override:95.1%;descent-override:29.9%;line-gap-override:0%}
@font-face{font-family:"SS4 Fallback";src:local("Georgia");size-adjust:93.4%;ascent-override:110.9%;descent-override:35.9%;line-gap-override:0%}
@font-face{font-family:"SS4 Fallback N";src:local("Noto Serif"),local("NotoSerif-Regular");size-adjust:86.1%;ascent-override:120.3%;descent-override:38.9%;line-gap-override:0%}
@font-face{font-family:"SS4 Fallback T";src:local("Times New Roman"),local("Liberation Serif"),local("Tinos");size-adjust:102.8%;ascent-override:100.8%;descent-override:32.6%;line-gap-override:0%}
@layer tokens{:root{--font-sans:"Onest","Onest Fallback","Onest Fallback R",system-ui,sans-serif;--font-serif:"SS4","SS4 Fallback","SS4 Fallback N","SS4 Fallback T",serif}}
CSSEOF

for f in "$PUB/$N_ONEST" "$PUB/$N_CYR" "$PUB/$N_LAT" "$TTF"/*.ttf; do printf "  %-34s %6s КБ\n" "$(basename "$f")" "$(kb "$f")"; done
echo "✓ шрифты готовы"
