// Line Reader — 화면 문구 (background · popup · list · content script 공용)
// 브라우저 UI 언어가 한국어면 한국어, 그 밖의 언어는 모두 영어로 보여 준다.
// (manifest 의 설명·단축키 이름은 _locales/ 에서 같은 규칙으로 골라진다: ko → ko, 그 외 → default_locale en)
globalThis.LineReaderI18n = (() => {
  const MESSAGES = {
    ko: {
      // 팝업
      statusOn: '이 탭에서 켜짐',
      statusOff: '이 탭에서 꺼짐',
      statusUnavailable: '이 탭에서 사용 불가',
      statusLoading: '확인 중…',
      toggleOn: '이 탭에서 켜기',
      toggleOff: '이 탭에서 끄기',
      toggleResume: (pct) => `이어 읽기 · ${pct}%`,
      unavailableNote: '이 페이지(chrome://, 웹 스토어, PDF 등)에서는 사용할 수 없습니다.',
      settingsScope: '설정은 모든 탭에서 공유되며, 리더를 켠 탭에 적용됩니다.',
      fontHeading: '본문 글꼴',
      fontSite: '사이트 기본',
      fontSans: '고딕체',
      fontSerif: '명조체',
      fontMono: '고정폭',
      fontCustom: '직접 입력',
      fontName: '글꼴 이름',
      fontPlaceholder: '맑은 고딕',
      fontHelp: '기기에 설치된 글꼴 이름을 입력하세요.',
      colorHeading: '하이라이트 색상',
      reset: '기본값으로',
      hueLabel: '직접 선택 (색조)',
      hexLabel: '색상 코드',
      colorYellow: '노랑',
      colorGreen: '연두',
      colorSky: '하늘',
      colorPink: '분홍',
      colorOrange: '주황',
      colorPurple: '보라',
      padHeading: '하이라이트 여백',
      padX: '좌우',
      padY: '위아래',
      padDesc: '같은 줄의 앞뒤 글자나 위아래 줄을 덮지 않도록 자동으로 줄어듭니다.',
      dimHeading: '주변 흐리게',
      dimColor: '색',
      dimColorPage: '배경색',
      dimColorPageTitle: '페이지 배경색(대개 흰색)으로 덮습니다',
      dimColorBlack: '검정',
      dimColorBlackTitle: '검정으로 덮어 어둡게 합니다',
      dimStrength: '강도',
      previewLabel: '미리보기',
      previewBefore: '글을 읽다 보면',
      previewMark: '지금 읽는 문장은 이렇게 강조됩니다.',
      previewAfter: '다음 문장은 ↓ 키로 넘어갑니다.',
      resumeHeading: '이어 읽기',
      resumeDesc: '읽던 위치를 저장해 두고 다음에 이어 읽습니다.',
      openList: '읽던 글 목록',
      footToggle: '켜기/끄기',
      footMove: '이동',
      footExit: '끄기',
      changeShortcut: '단축키 변경',
      shortcutUnset: '미지정',

      // 읽던 글 목록
      listPageTitle: '읽던 글 — Line Reader',
      listHeading: '읽던 글',
      listSubBefore: '글을 열고',
      listSubAfter: '또는 툴바 아이콘으로 켜면, 저장된 문장부터 이어 읽습니다.',
      resumeOffBanner: '이어 읽기가 꺼져 있어 새로 읽는 위치는 저장되지 않습니다.',
      turnOn: '켜기',
      searchPlaceholder: '제목·주소·문장 검색  ( / )',
      searchLabel: '검색',
      viewLabel: '보기',
      filterAll: '전체',
      filterReading: '읽는 중',
      filterDone: '다 읽음',
      clearAll: '전체 삭제',
      clearShown: (n) => `표시된 ${n}개 삭제`,
      total: (n) => `${n}개`,
      emptyTitle: '아직 저장된 글이 없습니다',
      emptyBody: '글에서 Line Reader를 켜고 ↑/↓ 로 읽어 나가면 위치가 자동으로 저장됩니다.',
      noResultsTitle: '검색 결과가 없습니다',
      noResultsBody: '다른 검색어를 입력해 보세요.',
      noMatchTitle: '해당하는 글이 없습니다',
      done: '다 읽음',
      percentRead: (pct) => `${pct}% 읽음`,
      removeTitle: '목록에서 삭제',
      removeLabel: (title) => `${title} 삭제`,
      justNow: '방금',
      deleted: (n) => (n === 1 ? '삭제했습니다' : `${n}개를 삭제했습니다`),
      undo: '되돌리기',

      // 페이지 안 (content script)
      hudKeys: '↑↓ 이동 · Esc 끄기',
      lastSentence: '마지막 문장입니다',
      firstSentence: '첫 문장입니다',
      resumed: (pct) => `읽던 위치부터 이어 읽습니다 · ${pct}%`,
      resumeNotFound: '읽던 문장을 찾지 못해 지금 화면부터 읽습니다',
      unsupportedBrowser: '이 브라우저 버전은 Line Reader를 지원하지 않습니다',
      noSentences: '이 페이지에서 읽을 문장을 찾지 못했습니다',

      // 툴바 아이콘 (background)
      badgeResume: '이어',
      actionResumeTitle: '켜면 읽던 위치부터 이어 읽습니다',
    },

    en: {
      statusOn: 'On in this tab',
      statusOff: 'Off in this tab',
      statusUnavailable: 'Unavailable in this tab',
      statusLoading: 'Checking…',
      toggleOn: 'Turn on for this tab',
      toggleOff: 'Turn off for this tab',
      toggleResume: (pct) => `Resume reading · ${pct}%`,
      unavailableNote: "Can't run on this page (chrome://, Web Store, PDFs, etc.).",
      settingsScope: 'Settings are shared across tabs and apply wherever Line Reader is on.',
      fontHeading: 'Reading font',
      fontSite: 'Site default',
      fontSans: 'Sans serif',
      fontSerif: 'Serif',
      fontMono: 'Monospace',
      fontCustom: 'Custom',
      fontName: 'Font name',
      fontPlaceholder: 'e.g. Georgia',
      fontHelp: 'Enter the name of a font installed on your device.',
      colorHeading: 'Highlight color',
      reset: 'Reset',
      hueLabel: 'Custom (hue)',
      hexLabel: 'Color code',
      colorYellow: 'Yellow',
      colorGreen: 'Green',
      colorSky: 'Sky blue',
      colorPink: 'Pink',
      colorOrange: 'Orange',
      colorPurple: 'Purple',
      padHeading: 'Highlight padding',
      padX: 'Sides',
      padY: 'Top/bottom',
      padDesc: 'Shrinks automatically so it never covers neighboring words or lines.',
      dimHeading: 'Dim surroundings',
      dimColor: 'Color',
      dimColorPage: 'Background',
      dimColorPageTitle: "Cover with the page's background color (usually white)",
      dimColorBlack: 'Black',
      dimColorBlackTitle: 'Cover with black to darken',
      dimStrength: 'Strength',
      previewLabel: 'Preview',
      previewBefore: 'As you read along,',
      previewMark: 'the current sentence is highlighted like this.',
      previewAfter: 'Press ↓ for the next one.',
      resumeHeading: 'Resume reading',
      resumeDesc: 'Saves your place so you can pick up where you left off.',
      openList: 'Reading list',
      footToggle: 'on/off',
      footMove: 'move',
      footExit: 'off',
      changeShortcut: 'Change shortcut',
      shortcutUnset: 'Not set',

      listPageTitle: 'Reading list — Line Reader',
      listHeading: 'Reading list',
      listSubBefore: 'Open a page and press',
      listSubAfter: 'or click the toolbar icon to continue from the saved sentence.',
      resumeOffBanner: "Resume reading is off, so new reading positions aren't saved.",
      turnOn: 'Turn on',
      searchPlaceholder: 'Search title, URL, or text  ( / )',
      searchLabel: 'Search',
      viewLabel: 'View',
      filterAll: 'All',
      filterReading: 'Reading',
      filterDone: 'Finished',
      clearAll: 'Delete all',
      clearShown: (n) => `Delete ${n} shown`,
      total: (n) => (n === 1 ? '1 item' : `${n} items`),
      emptyTitle: 'Nothing saved yet',
      emptyBody: 'Turn on Line Reader on a page and read with ↑/↓ — your place is saved automatically.',
      noResultsTitle: 'No results',
      noResultsBody: 'Try a different search.',
      noMatchTitle: 'Nothing here',
      done: 'Finished',
      percentRead: (pct) => `${pct}% read`,
      removeTitle: 'Remove from list',
      removeLabel: (title) => `Remove ${title}`,
      justNow: 'just now',
      deleted: (n) => (n === 1 ? 'Deleted' : `Deleted ${n} items`),
      undo: 'Undo',

      hudKeys: '↑↓ move · Esc off',
      lastSentence: 'This is the last sentence',
      firstSentence: 'This is the first sentence',
      resumed: (pct) => `Resuming where you left off · ${pct}%`,
      resumeNotFound: "Couldn't find where you left off — reading from this screen",
      unsupportedBrowser: "This browser version doesn't support Line Reader",
      noSentences: 'No sentences to read on this page',

      badgeResume: '↩',
      actionResumeTitle: 'Turn on to resume where you left off',
    },
  };

  // 확장 안에서는 브라우저 UI 언어, 확장 밖(test/demo.html)에서는 navigator.language 로 고른다.
  const uiLanguage = globalThis.chrome?.i18n?.getUILanguage?.() || globalThis.navigator?.language || 'en';
  const locale = /^ko\b/i.test(uiLanguage) ? 'ko' : 'en';
  const dict = MESSAGES[locale];

  /** 문구를 돌려준다. 인자가 필요한 문구는 함수로 정의돼 있다. */
  function t(key, ...args) {
    const m = dict[key] ?? MESSAGES.en[key];
    if (m == null) return key;
    return typeof m === 'function' ? m(...args) : m;
  }

  // HTML 의 data-i18n="키" → 글자, data-i18n-attr="속성:키; 속성:키" → 속성 값
  function localize(root = document) {
    if (root === document) document.documentElement.lang = locale;
    for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
    for (const el of root.querySelectorAll('[data-i18n-attr]')) {
      for (const pair of el.dataset.i18nAttr.split(';')) {
        const [attr, key] = pair.split(':').map((s) => s.trim());
        if (attr && key) el.setAttribute(attr, t(key));
      }
    }
  }

  return Object.freeze({ locale, t, localize });
})();
