# Chrome 웹 스토어 제출 가이드

Line Reader를 Chrome 웹 스토어에 올리는 절차와, 대시보드에 그대로 붙여 넣을 문구를 정리한 문서입니다.

> 이 가이드는 2026년 12월 기준이며, 패키지 버전은 Line Reader 0.8.0입니다. 스토어 요구사항과 등록비는 바뀔 수 있으니 제출할 때 대시보드 안내를 우선하세요.

## 1. 준비 상태

| 항목 | 상태 | 비고 |
| --- | --- | --- |
| 외부 통신·원격 코드 | ✅ 없음 | `fetch`·외부 스크립트·`eval` 없음. 모든 코드가 패키지 안에 있음 |
| 권한 | ✅ 최소 | `activeTab`, `scripting`, `storage`. 모든 사이트 접근(호스트) 권한이 없어 심사 부담이 적음 |
| 128px 아이콘 | ✅ 반영 | 그림 96×96 + 사방 16px 투명 여백, 어두운 배경용 옅은 흰색 외곽 광 (`icons/icon128.png`) |
| 스크린샷 (최소 1장) | ✅ 2장 준비 | [문장 강조 화면 PNG](assets/line-reader-screenshot.png), [리더 옵션 화면 PNG](assets/line-reader-options.png) (각 1280×800) |
| 개인정보처리방침 URL | ⬜ 필요 | [`privacy-policy.md`](privacy-policy.md)를 공개 주소에 게시 |
| 작은 프로모션 타일 440×280 | ⬜ 권장 | 필수는 아니지만, 없으면 스토어 목록에서 타일이 있는 확장 뒤에 표시됨 |

> 아이콘 크기별 처리: 128·48px은 스토어 규격(96/128 = 75%)에 맞춰 여백을 넣었고, 툴바용 16·32px은 작은 크기에서 잘 보이도록 기존처럼 꽉 채운 그림을 유지합니다.

## 2. 개발자 등록 (처음 한 번)

1. [Chrome 웹 스토어 개발자 대시보드](https://chrome.google.com/webstore/devconsole)에 Google 계정으로 로그인합니다.
2. Google 계정에 **2단계 인증**이 켜져 있어야 합니다.
3. 개발자 계약에 동의하고 **등록비 US$5**(1회)를 결제합니다.
4. **판매자(trader) 여부**를 선언합니다. 무료 개인 프로젝트라면 "판매자 아님"을 고릅니다.
5. 게시자 이름·연락처 이메일을 설정하고 이메일 인증을 마칩니다.

## 3. 패키징 (zip 만들기)

프로젝트 폴더에서 실행합니다. 개발용 파일(`test/`, `docs/`, `README.md`, `README.ko.md`, `AGENTS.md`, `CLAUDE.md`, 숨김 파일)은 빼고, `manifest.json`이 zip의 맨 위에 오게 합니다.

```sh
VERSION=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' manifest.json)
zip -r "line-reader-$VERSION.zip" . -x "test/*" "docs/*" "README.md" "README.ko.md" "AGENTS.md" "CLAUDE.md" ".*" "*/.*" "*.zip"
unzip -l "line-reader-$VERSION.zip"   # manifest.json 이 맨 위에 있는지 확인
```

- 업로드할 때마다 `manifest.json`의 `version`이 이전에 올린 것보다 커야 합니다. [저장소 버전 규칙](../AGENTS.md#extension-versioning)
- 올리기 전에 `chrome://extensions` → **압축해제된 확장 프로그램 로드**로 한 번 더 동작을 확인합니다.

## 4. 대시보드 입력

대시보드 → **새 항목** → zip 업로드 후, 왼쪽 탭을 차례로 채웁니다.

### 4.1 패키지 (Package)

zip을 올리면 `manifest.json`의 이름·버전·설명·권한이 자동으로 읽힙니다. 요약(최대 132자)은 `manifest.json`의 `description`이 그대로 쓰이는데, 이 값은 `__MSG_extDescription__` 이라 실제 문구는 `_locales/en/messages.json`(기본)과 `_locales/ko/messages.json`에 있습니다. 스토어도 언어별로 이 문구를 보여 줍니다.

> 현재 문구: `현재 화면의 글을 한 문장씩 하이라이트하고 ↑/↓ 키로 이전·다음 문장을 읽습니다.`

### 4.2 스토어 등록정보 (Store listing)

| 항목 | 입력 |
| --- | --- |
| 상세 설명 | 아래 문구 |
| 카테고리 | 예: 접근성(Accessibility) 또는 도구(Tools) |
| 언어 | 한국어 |
| 스토어 아이콘 | `icons/icon128.png` |
| 스크린샷 | 1280×800 (또는 640×400), 1~5장, 모서리 둥글리기·여백 없이 꽉 채움 |
| 작은 프로모션 타일 | 440×280 (선택, 권장) |
| 마키 프로모션 타일 | 1400×560 (선택, 홈 상단 캐러셀용) |
| 홈페이지·지원 URL | 선택 (GitHub 저장소 등) |

**스크린샷 추천 장면**

1. 긴 글에서 문장 하나가 강조되고 주변이 흐려진 화면 (대표 이미지)
2. 팝업 설정 (색상·여백·주변 흐리게·이어 읽기)
3. 읽던 글 목록 페이지
4. 다시 켰을 때 `읽던 위치부터 이어 읽습니다` 표시가 뜬 화면

> 프로모션 타일은 스크린샷을 그대로 쓰지 말고 브랜드(아이콘·이름)를 중심으로, 채도 있는 색으로 영역을 꽉 채우는 것이 권장됩니다. 텍스트는 적게 넣습니다.

**상세 설명 (붙여 넣기용)**

```text
한 문장씩, 집중해서 읽으세요.

Line Reader는 웹페이지의 글을 한 문장씩 강조해 보여 줍니다. ↑/↓ 키로 이전·다음 문장으로 넘어가고, 지금 읽는 문장 외의 화면은 흐리게 처리해 긴 글도 흐름을 놓치지 않고 읽을 수 있습니다.

주요 기능
• 한 문장씩 하이라이트 — 화면에 보이는 첫 본문 문장부터 시작합니다. 원하는 문장을 클릭해서 고를 수도 있습니다.
• 키보드로 이동 — ↑/↓ 로 이동, Esc 로 끄기, Alt+Shift+R 로 켜기/끄기 (단축키 변경 가능)
• 자동 스크롤 — 읽는 문장이 항상 화면 가운데쯤(40~60%)에 머물도록 스크롤합니다.
• 주변 흐리게 — 현재 문장 외의 화면을 흐리게 해 집중을 돕습니다. 강도를 조절할 수 있습니다.
• 하이라이트 색상·여백 — 6가지 기본 색 또는 원하는 색, 글자와 배경 사이 여백을 조절합니다.
• 이어 읽기 — 읽던 위치를 저장해 두고 다음에 그 문장부터 이어 읽습니다. 목록에서 글별 진행률을 확인할 수 있습니다.

개인정보
• 툴바 아이콘이나 단축키로 직접 켠 탭에서만 동작합니다.
• 설정과 읽던 위치는 이 브라우저에만 저장되며, 어떤 데이터도 외부로 보내지 않습니다.
```

### 4.3 개인정보 보호 (Privacy practices)

로컬에만 저장하더라도 **데이터 사용 공개와 개인정보처리방침이 필수**입니다 ([User Data FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq) 3번·14번). 리뷰어를 위해 영어 문구를 함께 적어 둡니다.

**단일 목적 (Single purpose)**

```text
웹페이지의 글을 한 문장씩 강조하고, 키보드로 이전·다음 문장을 이동하며 읽도록 돕습니다.
```

```text
Helps users read web pages one sentence at a time by highlighting the current sentence and moving to the previous/next sentence with the arrow keys.
```

**권한별 사유 (Permission justification)**

| 권한 | 한국어 | English |
| --- | --- | --- |
| `activeTab` | 사용자가 툴바 아이콘이나 단축키를 누른 탭에서만 동작하기 위해 사용합니다. 모든 사이트 접근 권한을 요청하지 않습니다. | Used so the extension runs only on the tab where the user clicks the toolbar icon or presses the shortcut, instead of requesting access to all sites. |
| `scripting` | 사용자가 켠 탭에 문장 하이라이트·키보드 이동 스크립트를 넣기 위해 사용합니다. | Used to inject the sentence highlighting and keyboard navigation script into the tab the user activated. |
| `storage` | 하이라이트 색상·여백 등 설정과, 이어 읽기를 위한 읽던 위치를 브라우저에만 저장하기 위해 사용합니다. | Used to store settings (highlight color, padding, etc.) and reading positions for the resume feature locally in the browser. |

**원격 코드 (Remote code)**: `아니요, 원격 코드를 사용하지 않습니다` (No, I am not using remote code)

**데이터 사용 (Data usage)** — 수집 항목 체크

| 항목 | 체크 | 이유 |
| --- | --- | --- |
| 웹 기록 (Web history) | ✅ | 이어 읽기를 위해 읽던 페이지 주소를 저장 |
| 웹사이트 콘텐츠 (Website content) | ✅ | 위치 복원·목록 표시를 위해 페이지 제목과 읽던 문장을 저장 |
| 그 밖의 항목 (개인 식별 정보, 건강, 금융, 인증, 개인 통신, 위치, 사용자 활동) | ⬜ | 다루지 않음 |

아래 세 가지 인증 문항은 모두 체크합니다.

- 승인된 사용 사례 외에 제3자에게 사용자 데이터를 판매하거나 전송하지 않음
- 항목의 단일 목적과 관련 없는 용도로 사용자 데이터를 사용하거나 전송하지 않음
- 신용도 판단이나 대출 목적으로 사용자 데이터를 사용하거나 전송하지 않음

**개인정보처리방침 URL**: [`privacy-policy.md`](privacy-policy.md)를 GitHub Pages·Gist·Notion 공개 페이지 등에 올리고 그 주소를 입력합니다. 올리기 전에 문서의 `<연락처 이메일>`, `<contact email>`을 실제 주소로 바꿉니다.

### 4.4 배포 (Distribution)

- **결제**: 무료
- **공개 범위**
  - 공개 (Public): 누구나 검색·설치
  - 미등록 (Unlisted): 링크를 아는 사람만 설치. 처음에는 이걸로 올려 확인해 보는 방법도 있습니다.
  - 비공개 (Private): 지정한 테스터만 설치
- **지역**: 전체

## 5. 심사와 이후

1. **검토를 위해 제출** → 보통 며칠 안에 결과가 이메일로 옵니다. 상황에 따라 더 걸릴 수 있습니다.
2. **반려되면** 이메일에 적힌 정책 항목을 고쳐서 다시 제출합니다. 자주 나오는 사유는 설명과 실제 기능이 다른 경우, 권한 사유가 부족한 경우, 개인정보처리방침 누락입니다.
3. **업데이트**: `manifest.json`의 `version`을 올리고 [3. 패키징](#3-패키징-zip-만들기)대로 zip을 다시 만들어 **패키지** 탭에서 올린 뒤 다시 제출합니다. 설치된 사용자에게는 자동으로 배포됩니다.
4. 권한을 새로 추가하면 기존 사용자에게 다시 허용을 요청하고 확장이 사용 중지될 수 있으니, 권한은 꼭 필요할 때만 늘립니다.

## 참고 문서

- [Supplying Images](https://developer.chrome.com/docs/webstore/images) — 아이콘·스크린샷·프로모션 이미지 규격
- [Complete your listing information](https://developer.chrome.com/docs/webstore/cws-dashboard-listing) — 스토어 등록정보 탭
- [Privacy practices tab](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy) — 개인정보 보호 탭
- [User Data FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq) — 로컬 저장 데이터 공개·개인정보처리방침 요건
