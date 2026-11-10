#!/usr/bin/env bash
# IPTC в отдаваемых кадрах ИИ (90 §90.15.4, 70 §70.15.3): sharp при кодировании astro:assets выбрасывает XMP мастера,
# поэтому метку ставим после сборки. Шаг postbuild (core). usage (из site/): bash scripts/media/iptc-dist.sh [dist]
#   · dist/_astro/{zhkSlug}-*.{jpg,avif} и okoem-*.{jpg,avif} — кадры манифеста (планы, иконки, шрифты — не трогаем);
#   · dist/og/{zhk-*,default}.jpg — OG с кадром (make-og уже пишет XMP; повтор не меняет смысл);
#   · без exiftool — exit 1 (метка обязательна, 100 % проверяет iptc-check.mjs qa-gates).
set -euo pipefail
DIST="${1:-${OUT_DIR:-dist}}"
SITE="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
[[ -d $DIST ]] || { echo "✗ iptc-dist: нет $DIST"; exit 1; }
command -v exiftool >/dev/null || { echo "✗ iptc-dist: нужен exiftool (brew install exiftool)"; exit 1; }

# префиксы имён кадров: слаги ЖК из projects.yaml + общие okoem-
# shellcheck disable=SC2207 # слаги — [a-z-], без пробелов; bash 3.2 macOS без mapfile
SLUGS=($(sed -n 's/^    slug: \([a-z-]*\)$/\1/p' "$SITE/src/data/projects.yaml"))
(( ${#SLUGS[@]} )) || { echo "✗ iptc-dist: нет слагов в projects.yaml"; exit 1; }
shopt -s nullglob
files=()
for p in "${SLUGS[@]}" okoem; do files+=("$DIST"/_astro/"$p"-*.jpg "$DIST"/_astro/"$p"-*.avif); done
# OG — glob, не литерал: без make-og в prebuild папки og/ в сборке нет (nullglob убирает ненайденное)
files+=("$DIST"/og/zhk-*.jpg "$DIST"/og/defaul[t].jpg)
(( ${#files[@]} )) || { echo "· iptc-dist: кадров нет"; exit 0; }
exiftool -q -q -overwrite_original -api Compact=NoPadding,NoIndent,Shorthand \
  -XMP-iptcExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia" "${files[@]}"
echo "✓ iptc-dist: метка ИИ в ${#files[@]} файлах (${DIST})"
