#!/usr/bin/env bash
# 웹 리소스 빌드: 카드 데이터, Tailwind CSS, 오프라인 글꼴
set -euo pipefail
cd "$(dirname "$0")"
[ -d node_modules ] || npm install --no-audit --no-fund
python3 build_cards.py
cd ..
npx --prefix tools tailwindcss -c tools/tailwind.config.js -i web/css/src.css -o web/css/app.css --minify
# 글꼴: 한글 명조 700, Cinzel 600/700 (woff2만)
mkdir -p web/fonts
rm -f web/fonts/*.woff2
FS=tools/node_modules/@fontsource
{
  sed -e 's#, url(./files/[^)]*\.woff) format(.woff.)##' -e 's#url(./files/#url(./#' "$FS/noto-serif-kr/700.css"
  for w in 600 700; do sed -e 's#, url(./files/[^)]*\.woff) format(.woff.)##' -e 's#url(./files/#url(./#' "$FS/cinzel/latin-$w.css"; done
} > web/fonts/fonts.css
cp $FS/noto-serif-kr/files/noto-serif-kr-*-700-normal.woff2 web/fonts/
cp $FS/cinzel/files/cinzel-latin-600-normal.woff2 $FS/cinzel/files/cinzel-latin-700-normal.woff2 web/fonts/
grep -o 'url(./[^)]*)' web/fonts/fonts.css | sed 's#url(./##;s#)##' | while read -r f; do
  [ -f "web/fonts/$f" ] || { echo "글꼴 파일 없음: $f"; exit 1; }
done
echo "웹 빌드 완료"
