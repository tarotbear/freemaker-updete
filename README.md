# freemaker-updete

천기희경(天奇熙鏡) 안드로이드 앱의 자동 업데이트 배포 저장소입니다.

- `cheongi/update.json` — 최신 버전 정보 (versionCode, versionName, sha256, 변경 내용)
- `cheongi/cheongi.apk` — 최신 APK

앱은 시작할 때(6시간 간격) `update.json` 을 읽고, 설치된 버전보다 versionCode 가 크면 APK 를 내려받아
SHA-256 을 확인한 뒤 설치 화면을 띄웁니다. 같은 서명 키로 만든 APK 만 설치됩니다.
배포는 앱 소스의 `tools/publish-update.sh` 로 합니다.
