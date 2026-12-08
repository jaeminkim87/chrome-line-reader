# Line Reader 개인정보처리방침

시행일: 2026년 12월 1일

Line Reader(이하 "확장 프로그램")는 웹페이지의 글을 한 문장씩 강조해 읽도록 돕는 Chrome 확장 프로그램입니다. 이 방침은 확장 프로그램이 어떤 정보를 다루고 어떻게 보관하는지 설명합니다.

## 요약

- 모든 정보는 **사용자의 브라우저 안에만** 저장됩니다.
- 어떤 정보도 개발자나 제3자의 서버로 **보내지 않습니다**.
- 정보를 판매하거나, 광고·분석·신용 평가에 사용하지 않습니다.

## 다루는 정보

**1. 페이지 내용**
사용자가 툴바 아이콘이나 단축키로 확장 프로그램을 켠 탭에서만, 문장을 나누고 강조하기 위해 화면의 글을 읽습니다. 읽은 글은 그 탭 안에서만 처리되며, 아래 2번의 읽던 문장 외에는 저장하지 않습니다.

**2. 읽던 위치 (이어 읽기)**
문장을 옮기면 다음에 이어 읽을 수 있도록 다음 정보를 저장합니다.

- 페이지 주소 (`utm_*` 같은 추적 파라미터는 제거)
- 페이지 제목
- 읽던 문장의 텍스트 (최대 300자)
- 문서 안의 문장 위치와 전체 문장 수 (진행률 계산용)
- 저장 시각

팝업에서 **이어 읽기**를 끄면 새 위치를 저장하지 않습니다.

**3. 설정**
본문 글꼴 선택과 직접 입력한 글꼴 이름, 하이라이트 색상과 여백, 주변 흐리게 사용 여부와 강도, 이어 읽기 사용 여부를 저장합니다.

## 저장 위치와 보관 기간

- 모든 정보는 Chrome의 `chrome.storage.local`(사용자 기기)에 저장되며, Google 계정 동기화로도 전송되지 않습니다.
- 읽던 위치는 최근 200개까지 보관하고, 그보다 오래된 항목은 자동으로 삭제됩니다.
- 사용자는 **읽던 글 목록** 페이지에서 항목을 개별 또는 한꺼번에 삭제할 수 있습니다.
- 확장 프로그램을 삭제하면 저장된 정보도 모두 삭제됩니다.

## 제3자 제공

확장 프로그램은 정보를 외부로 전송하지 않으므로 제3자에게 제공하거나 판매하지 않습니다. 외부 서버와 통신하는 코드나 원격 코드도 포함하지 않습니다.

## 방침 변경

방침이 바뀌면 이 페이지에 새 시행일과 함께 게시합니다.

## 문의

<연락처 이메일>

---

# Line Reader Privacy Policy

Effective date: December 1, 2026

Line Reader (the "Extension") is a Chrome extension that helps users read web pages one sentence at a time. This policy explains what information the Extension handles and how it is stored.

## Summary

- All information is stored **only in the user's browser**.
- **No information is sent** to the developer or to any third-party server.
- Information is never sold or used for advertising, analytics, or creditworthiness.

## Information handled

**1. Page content**
The Extension reads the text on the page only in a tab where the user turned it on with the toolbar icon or keyboard shortcut, in order to split it into sentences and highlight them. The text is processed only within that tab and is not stored, except for the current sentence described in item 2.

**2. Reading position (resume reading)**
When the user moves between sentences, the Extension saves the following so reading can be resumed later:

- Page URL (with tracking parameters such as `utm_*` removed)
- Page title
- Text of the current sentence (up to 300 characters)
- Sentence position in the document and total sentence count (for progress)
- Time saved

Turning off **Resume reading** in the popup stops new positions from being saved.

**3. Settings**
Reading font choice and any custom font name, highlight color and padding, dim-surroundings on/off and strength, and whether resume reading is enabled.

## Storage and retention

- All information is stored in Chrome's `chrome.storage.local` on the user's device and is not synced through the user's Google account.
- Up to the 200 most recent reading positions are kept; older entries are deleted automatically.
- Users can delete entries individually or all at once on the **Reading list** page.
- Uninstalling the Extension deletes all stored information.

## Third parties

Because the Extension never transmits information, it does not share or sell information to third parties. It contains no code that communicates with external servers and no remotely hosted code.

## Changes

Changes to this policy will be posted on this page with a new effective date.

## Contact

<contact email>
