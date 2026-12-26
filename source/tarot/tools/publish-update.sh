#!/usr/bin/env bash
# 타로 앱 업데이트 배포: 릴리스 APK 를 빌드해 공개 배포 저장소(freemaker-updete)의 tarot/ 에 올린다.
# 사용법: tools/publish-update.sh "변경 내용"   (배포 저장소 위치는 UPDATE_REPO 로 바꿀 수 있음, 기본 ../freemaker-updete)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
UPD="${UPDATE_REPO:-$ROOT/../freemaker-updete}"
NOTES="${1:?변경 내용을 첫 인자로 주세요}"

[ -d "$UPD/.git" ] || { echo "배포 저장소가 없습니다: $UPD (git clone https://github.com/tarotbear/freemaker-updete)"; exit 1; }
GRADLE="$ROOT/android/app/build.gradle.kts"
CODE=$(sed -n 's/^ *versionCode *= *\([0-9]*\).*/\1/p' "$GRADLE")
NAME=$(sed -n 's/^ *versionName *= *"\([^"]*\)".*/\1/p' "$GRADLE")
grep -q "APP_VERSION = \"$NAME\"" "$ROOT/web/js/app.js" || { echo "web/js/app.js 의 APP_VERSION 이 $NAME 이 아닙니다"; exit 1; }

if [ -f "$UPD/tarot/update.json" ]; then
  OLD=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["versionCode"])' "$UPD/tarot/update.json")
  [ "$CODE" -gt "$OLD" ] || { echo "versionCode($CODE) 가 배포된 값($OLD) 보다 커야 합니다"; exit 1; }
fi

node "$ROOT/tests/shuffle.test.mjs"
node "$ROOT/tests/navigator.test.mjs"
(cd "$ROOT/android" && ./gradlew -q assembleRelease)
APK="$ROOT/android/app/build/outputs/apk/release/app-release.apk"
mkdir -p "$ROOT/dist" "$UPD/tarot"
cp "$APK" "$ROOT/dist/tagomi-tarot-$NAME.apk"
cp "$APK" "$UPD/tarot/tagomi-tarot.apk"
SHA=$(sha256sum "$APK" | cut -d' ' -f1)
SIZE=$(stat -c %s "$APK")
python3 - "$UPD/tarot/update.json" "$CODE" "$NAME" "$SHA" "$SIZE" "$NOTES" <<'PY'
import json, sys
p, code, name, sha, size, notes = sys.argv[1:]
json.dump({"versionCode": int(code), "versionName": name, "apk": "tarot/tagomi-tarot.apk",
           "sha256": sha, "size": int(size), "notes": notes}, open(p, "w"), ensure_ascii=False, indent=2)
open(p, "a").write("\n")
PY
cd "$UPD"
git add tarot/update.json tarot/tagomi-tarot.apk
git commit -q -m "타곰이 연구소 v$NAME ($CODE) 배포"
git push -q origin HEAD:main
echo "배포 완료: v$NAME ($CODE) sha256=$SHA"
