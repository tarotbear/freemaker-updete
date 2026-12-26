# freemaker-updete

안드로이드 앱들의 자동 업데이트 배포 저장소입니다. 앱마다 폴더 하나를 씁니다.

| 폴더 | 앱 | 내용 |
|---|---|---|
| `cheongi/` | 천기희경(天奇熙鏡) | `update.json`, `cheongi.apk` |
| `tarot/` | 타곰이 연구소 (타로) | `update.json`, `tagomi-tarot.apk` |

`update.json` 에는 최신 versionCode, versionName, sha256, 변경 내용이 들어 있습니다.
앱은 시작할 때 `update.json` 을 읽고, 설치된 버전보다 versionCode 가 크면 APK 를 내려받아
SHA-256 을 확인한 뒤 설치 화면을 띄웁니다. 같은 서명 키로 만든 APK 만 설치됩니다.
배포는 각 앱 소스의 `tools/publish-update.sh` 로 합니다.

앱 소스는 `source/` 폴더에 있습니다 (서명 키 제외).
