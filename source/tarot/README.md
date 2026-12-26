# 타곰이 연구소 — 78카드 타로 앱

안드로이드 WebView 앱입니다. 인터넷 없이 동작합니다 (글꼴·CSS·카드 그림 모두 앱 안에 포함).

## 핵심
- **현실 셔플**: 카드 순서와 정·역방향은 손동작의 결과로만 바뀝니다. 결과 카드를 따로 뽑는 난수는 없습니다.
  - 테이블 워시: 78장을 2D 물리로 문질러 섞음. 손가락으로 직접 문지를 수 있고, 손을 떼면 자동 손이 섞음. 반 바퀴 넘게 돈 카드만 역방향이 됨.
  - 모으기: 먼저 모인 카드가 아래에 깔림.
  - 오버핸드(힌두) 셔플, 리플 셔플(길버트-섀넌-리즈 모형), 3단 컷(터치한 순서대로 합침).
  - 덱은 리딩 후에도 그대로 남고, 뽑은 카드는 덱 맨 위로 돌아감 (설정에서 새 덱으로 초기화 가능).
  - 섞임 게이지: 셔플 시작 때 덱과 비교해 원래 순서가 얼마나 남았는지 표시 (컷만으로는 올라가지 않음).
- **카드 뜻**: `data/*.txt` (사용자 확정 키워드)만 사용. `tools/build_cards.py`가 `web/js/cards-data.js`로 변환.
- **스프레드**: 타곰이 모드 8종(원본 유지) + 기본 스프레드 7종(원카드, 쓰리카드 2종, 예/아니오, 켈틱 크로스, 호스슈, 관계).
- 카드 사전, 리딩 기록 저장·공유, 메모, 역방향 사용 여부, 화면 배율.
- **이어 하기**: 펼친 뒤에는 고른 카드·뒤집은 카드·메모를 계속 보관해, 앱이 꺼졌다 켜져도 그 리딩에서 이어진다 (`tagomi_draft_v1`).

## 폴더
| 폴더 | 내용 |
|---|---|
| `web/` | 앱 화면 (HTML·JS·CSS·그림·글꼴) |
| `data/` | 카드 뜻 원문, 원본 v1.1 HTML |
| `tools/` | 카드 데이터·Tailwind·글꼴 빌드 |
| `tests/` | 셔플 엔진 검사 (`node tests/shuffle.test.mjs`) |
| `android/` | WebView 앱 프로젝트 |

## 빌드
```bash
bash tools/build_web.sh                 # 카드 데이터, CSS, 글꼴
node tests/shuffle.test.mjs             # 셔플 검사
cd android && ./gradlew assembleRelease # app/build/outputs/apk/release/app-release.apk
```
`android/local.properties`에 `sdk.dir=안드로이드 SDK 경로`가 필요합니다.
서명 키 `android/keystore/tagomi.jks`는 업데이트 설치를 위해 저장소에 넣어 두었습니다 (개인 저장소 전용).

## 카드 그림
라이더-웨이트-스미스 덱(1909) 스캔, [tarot-json](https://github.com/metabismuth/tarot-json) (MIT).

## 타곰이 AI (해석 도우미)
인터넷도 외부 AI도 쓰지 않는 규칙 기반 전문가 시스템이다 (`web/js/ai/`).

- `lexicon.js` — 사용자 키워드를 분류하는 사전: 어조(밝음/어두움), 주제(연애·일·돈·공부·건강·사람), 속도(빠름/느림), 질문 형태. 틀린 분류는 `OVERRIDE`에 적어 고친다.
- `engine.js` — 질문 이해 → 키워드 분류 → 자리 무게 × 카드 어조로 저울질, 흐름 모양, 속도, 도움/걸림 카드, 엇갈림을 추론하고 근거를 남긴다.
- `talk.js` — 추론 결과를 문장으로 바꾼다. `chat.js` — 사용자가 적은 말의 의도를 찾아 답한다 (언제·어떻게·왜·결과·조심할 점·상대 마음·카드 번호·주제 바꾸기·감정 말).
- 카드 뜻은 사용자 키워드만 쓴다. `tests/navigator.test.mjs`가 안내와 대화에 나오는 따옴표 속 말이 모두 키워드 DB에 있는지 확인한다.

## 자동 업데이트
공개 배포 저장소 [tarotbear/freemaker-updete](https://github.com/tarotbear/freemaker-updete)의 `tarot/` 폴더를 쓴다 (천기희경과 같은 방식, 토큰 불필요).

- `tarot/update.json` — versionCode, versionName, sha256, size, 변경 내용
- `tarot/tagomi-tarot.apk` — 최신 APK

배포 순서
1. `android/app/build.gradle.kts`의 versionCode·versionName, `web/js/app.js`의 `APP_VERSION`을 올린다.
2. 배포 저장소를 옆에 클론해 두고 (`../freemaker-updete`) `tools/publish-update.sh "변경 내용"`을 실행한다.
   테스트 → 릴리스 빌드 → APK·update.json 복사 → 배포 저장소에 커밋·푸시까지 한다.

앱은 켤 때(6시간 간격) 또는 설정 › 앱 업데이트 › [지금 확인]으로 update.json을 읽고, versionCode가 크면 알림을 띄운다.
[업데이트]를 누르면 내려받아 SHA-256과 패키지 이름·버전을 확인한 뒤 설치 창을 띄운다.
같은 서명 키(`android/keystore/tagomi.jks`)로 빌드한 APK만 설치된다. 1.2.0은 한 번 직접 설치해야 하고 그 뒤부터 자동 업데이트가 된다.
