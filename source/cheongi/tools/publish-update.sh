#!/usr/bin/env bash
# 천기희경 업데이트 배포: APK 빌드 → 공개 저장소 tarotbear/freemaker-updete 에 APK와 update.json 올리기
# 사용법: tools/publish-update.sh "이번 버전 변경 내용"
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REPO_DIR="${REPO_DIR:-/home/user/freemaker-updete}"
NOTES="${1:-새 버전이 나왔습니다.}"

(cd "$ROOT/android" && /opt/gradle-8.14.3/bin/gradle --no-daemon -q assembleRelease)
APK="$ROOT/android/app/build/outputs/apk/release/app-release.apk"
CODE=$(grep -oP "versionCode \K[0-9]+" "$ROOT/android/app/build.gradle")
NAME=$(grep -oP "versionName '\K[^']+" "$ROOT/android/app/build.gradle")
SHA=$(sha256sum "$APK" | cut -d' ' -f1)

if [ ! -d "$REPO_DIR/.git" ]; then
  git clone --depth 1 --branch main https://github.com/tarotbear/freemaker-updete "$REPO_DIR"
fi
cd "$REPO_DIR"
git pull --ff-only origin main
mkdir -p cheongi
cp "$APK" cheongi/cheongi.apk
python3 - "$CODE" "$NAME" "$SHA" "$NOTES" > cheongi/update.json <<'PY'
import json, sys
code, name, sha, notes = sys.argv[1:5]
print(json.dumps({"versionCode": int(code), "versionName": name, "apk": "cheongi/cheongi.apk", "sha256": sha, "notes": notes}, ensure_ascii=False, indent=2))
PY
git add cheongi
git commit -m "천기희경 v$NAME ($CODE) 배포" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push origin main
echo "배포 완료: v$NAME ($CODE) sha256=$SHA"
