// Line Reader — content script
// 페이지의 보이는 글을 문장 단위로 나누고, 현재 문장을 CSS Custom Highlight API로 표시한다.
// 글꼴을 바꿀 때만 본문 요소를 표시해 사용자 스타일을 적용한다. 텍스트 노드는 감싸지 않는다.
(() => {
  const VERSION = globalThis.chrome?.runtime?.getManifest?.().version ?? 'dev';
  const prev = globalThis.__lineReader;
  if (prev?.version === VERSION) return;
  // 확장 프로그램 업데이트 후 같은 탭에 남아 있던 이전 버전이 있으면 끄고 교체한다.
  try {
    if (prev?.isActive?.()) prev.toggle();
  } catch {
    /* 이전 버전 정리 실패는 무시 */
  }

  const Settings = globalThis.LineReaderSettings;
  const Positions = globalThis.LineReaderPositions;
  const { t } = globalThis.LineReaderI18n;
  const HIGHLIGHT_NAME = 'line-reader-current';
  const HUD_ID = '__line-reader-hud';
  const DIM_ID = '__line-reader-dim';
  const PAD_ID = '__line-reader-pad';
  const HUD_KEYS_TEXT = t('hudKeys');
  // 문장을 옮긴 뒤 이만큼 멈춰 있으면 읽던 위치를 저장한다 (↓를 연타할 때 매번 쓰지 않도록)
  const SAVE_DELAY_MS = 800;

  // 읽기 대상에서 제외할 요소(하위 트리 전체를 건너뜀)
  const SKIP_TAGS = new Set([
    'script', 'style', 'noscript', 'template', 'head', 'title',
    'textarea', 'input', 'select', 'option', 'button',
    'math', 'iframe', 'object', 'embed', 'audio',
  ]);
  // 그림: 문장 사이에 끼는 독립된 이동 단위로 넣는다 (안쪽의 글 — svg <text>, canvas 대체 내용 등 — 은 읽지 않음).
  const MEDIA_TAGS = new Set(['img', 'svg', 'video', 'canvas']);
  const MEDIA_SEL = [...MEDIA_TAGS].join(', ');
  const FRAME_SEL = `${MEDIA_SEL}, pre`;
  const MEDIA_MIN_SIDE = 48; // 이보다 작은 그림(아이콘·이모지·작은 프로필 사진)은 건너뛴다 (px)
  const MEDIA_MIN_AREA = 96 * 96;
  const FRAME_MIN = 3; // 그림과 코드 블록의 최소 테두리 두께(px)
  const LAZY_ATTRS = ['data-src', 'data-lazy-src', 'data-original', 'data-srcset'];
  const MAIN_SEL = 'main, article, [role="main"]';
  const NAV_SEL =
    'nav, aside, [role="navigation"], [role="complementary"], [role="banner"], [role="contentinfo"], [role="menu"], [role="menubar"], [role="toolbar"]';
  // 포커스가 여기에 있으면 화살표 키를 페이지에 양보한다.
  const ARROW_WIDGET_SEL =
    'input, textarea, select, video, audio, [contenteditable=""], [contenteditable="true"], [role="listbox"], [role="menu"], [role="menubar"], [role="slider"], [role="spinbutton"], [role="tree"], [role="grid"], [role="combobox"], [role="radiogroup"], [role="tablist"]';
  const FONT_ATTR = 'data-line-reader-reading-font';
  const FONT_EXCLUDED_SEL = `form, button, [role="button"], [contenteditable]:not([contenteditable="false"]), pre, code, kbd, samp, ${ARROW_WIDGET_SEL}`;

  // 내가 일으킨 smooth scroll이 끝나기 전에는 "사용자가 화면을 옮겼다"고 판단하지 않는다.
  const SCROLL_SETTLE_MS = 1200;
  // 읽는 문장을 둘 화면 높이 구간 (scrollToRect 참고)
  const BAND_TOP = 0.4;
  const BAND_BOTTOM = 0.6;
  const VIEW_MARGIN = 12; // 화면보다 긴 문장을 올릴 때 화면 위·아래에 남길 여백(px)

  let active = false;
  let starting = null; // 켜는 중(저장된 위치를 읽는 동안)의 Promise
  // 문장 { sn, so, en, eo, text } — 시작/끝 텍스트 노드와 오프셋
  // 그림·코드 블록 { el, sn: el, so: 0, en: el, eo, text } — 문서 순서 비교에 같은 구조를 쓴다.
  let sentences = [];
  let idx = -1;
  let dirty = false;
  let highlight = null;
  let hud = null;
  let hudPos = null;
  let hudKeys = null;
  let hudTimer = 0;
  let observer = null;
  let programmaticScrollUntil = 0;
  let pendingScroll = null; // { el, top }: 내가 시작한 smooth scroll 의 목표 위치
  let colorSheet = null;
  let fontSheet = null;
  let fontTargets = new Set();
  let fontTargetsDirty = false;
  let currentRange = null;
  let currentFrame = null; // 그림이나 코드 블록은 Range 대신 요소 둘레를 강조한다.

  // 하이라이트 여백 · 주변 흐리게 (문서 크기 막 두 장)
  let padEl = null;
  let dimEl = null;
  let dimEnabled = true;
  let dimStrength = 0.6;
  let dimColor = 'page'; // 'page': 페이지 배경색으로 덮기 · 'black': 검정으로 덮기
  let dimBg = 'Canvas'; // 감지한 페이지 배경색
  let overlayW = 0;
  let overlayH = 0;
  let overlaySizeDirty = true;
  let overlayRaf = 0;
  let padClip = '';
  let dimClip = '';
  let padX = Settings?.DEFAULTS.highlightPadX ?? 6; // 팝업의 '하이라이트 여백' 설정 (px)
  let padY = Settings?.DEFAULTS.highlightPadY ?? 5;
  let resizeObserver = null;

  // 이어 읽기
  let resumeEnabled = true;
  let pendingSave = null;
  let saveTimer = 0;

  // ───────────────────────── 하이라이트 색상 ─────────────────────────
  // content.css 의 ::highlight 규칙은 var(--line-reader-bg/fg)를 읽는다.
  // 변수 값은 adoptedStyleSheets 로 주입한다: 페이지 DOM(노드·속성)을 건드리지 않고 CSP의 영향도 받지 않는다.
  // 시트가 사라지더라도 content.css 의 기본값(노랑)으로 표시된다.

  function applyColors(color) {
    const bg = Settings ? Settings.normalizeColor(color) : '#ffe066';
    const fg = Settings ? Settings.textColorFor(bg) : '#111111';
    try {
      colorSheet ??= new CSSStyleSheet();
      colorSheet.replaceSync(`:root { --line-reader-bg: ${bg}; --line-reader-fg: ${fg}; }`);
      ensureColorSheet();
    } catch {
      /* 기본 색상으로 표시 */
    }
  }

  function ensureColorSheet() {
    if (colorSheet && !document.adoptedStyleSheets.includes(colorSheet)) {
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, colorSheet];
    }
  }

  function removeColorSheet() {
    if (colorSheet) document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== colorSheet);
  }

  function applyReadingFont(preference) {
    const family = Settings?.readingFontFamily(preference);
    if (!family) {
      clearReadingFont();
    } else {
      const first = !fontSheet;
      fontSheet ??= new CSSStyleSheet();
      fontSheet.replaceSync(`:root { --line-reader-reading-font: ${family}; }`);
      ensureReadingFontSheet();
      if (first) updateReadingFontTargets();
    }
    onLayoutChange();
  }

  function ensureReadingFontSheet() {
    if (fontSheet && !document.adoptedStyleSheets.includes(fontSheet)) {
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, fontSheet];
    }
  }

  function updateReadingFontTargets() {
    fontTargetsDirty = false;
    const next = new Set();
    for (const { nodes } of collectChunks({ skipAriaHidden: true })) {
      for (const node of nodes ?? []) {
        if (/\S/.test(node.data)) next.add(node.parentElement);
      }
    }
    for (const el of next) {
      if (el === document.body || el === document.documentElement || el.closest(FONT_EXCLUDED_SEL) || isPageChrome(el)) {
        next.delete(el);
      }
    }
    for (const el of fontTargets) {
      if (!next.has(el)) el.removeAttribute(FONT_ATTR);
    }
    for (const el of next) {
      if (!fontTargets.has(el)) el.setAttribute(FONT_ATTR, '');
    }
    fontTargets = next;
  }

  function clearReadingFont() {
    if (!fontSheet) return;
    for (const el of fontTargets) el.removeAttribute(FONT_ATTR);
    fontTargets.clear();
    fontTargetsDirty = false;
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((sheet) => sheet !== fontSheet);
    fontSheet = null;
  }

  // 팝업에서 설정을 바꾸면 켜져 있는 탭에도 바로 반영한다.
  function onStorageChanged(changes, area) {
    if (area !== 'local') return;
    if (changes.highlightColor) applyColors(changes.highlightColor.newValue);
    if (changes.readingFont) applyReadingFont(changes.readingFont.newValue);
    if (changes.highlightPadX || changes.highlightPadY) {
      applyPadSettings({
        highlightPadX: changes.highlightPadX ? changes.highlightPadX.newValue : padX,
        highlightPadY: changes.highlightPadY ? changes.highlightPadY.newValue : padY,
      });
    }
    if (changes.dimEnabled || changes.dimStrength || changes.dimColor) {
      applyDimSettings({
        dimEnabled: changes.dimEnabled ? changes.dimEnabled.newValue : dimEnabled,
        dimStrength: changes.dimStrength ? changes.dimStrength.newValue : dimStrength,
        dimColor: changes.dimColor ? changes.dimColor.newValue : dimColor,
      });
    }
    if (changes.resumeEnabled) {
      resumeEnabled = changes.resumeEnabled.newValue !== false;
      if (!resumeEnabled) cancelSave();
    }
  }

  // ───────────────────────── 하이라이트 여백 · 주변 흐리게 ─────────────────────────
  // ::highlight() 는 글자 상자에만 배경을 칠하고 padding 을 지원하지 않아 배경이 글자에 딱 붙는다.
  // 그래서 문서 전체 크기의 막 두 장을 문서 좌표(position:absolute)에 깔고 clip-path(evenodd)로 모양을 낸다.
  //  - 여백 막(PAD): 줄 상자를 여백만큼 넓힌 사각형에서 글자 상자를 뺀 '테두리'만 하이라이트 색으로 칠한다.
  //    글자 위는 덮지 않으므로 글자는 ::highlight 가 칠한 배경 위에 그대로 보인다.
  //  - 흐리게 막(DIM): 반투명 막(페이지 배경색 또는 검정)에서 여백을 포함한 줄 상자만 뚫는다.
  // 막이 문서 좌표에 있어서 창 스크롤 시 페이지와 함께 움직인다 → 스크롤 중에도 문장에서 밀리지 않는다.
  // pointer-events:none 이라 클릭·텍스트 선택은 그대로 페이지로 전달된다.

  // 여백 크기(padX, padY)는 팝업에서 바꾼다. 좌우 여백은 같은 줄 바로 앞뒤에 다른 글자가 있으면,
  // 위아래 여백은 줄 간격이 좁으면 그 글자·줄을 덮지 않을 만큼 자동으로 줄어든다.
  const PAD_SEAM = 0.5; // 여백 막과 ::highlight 배경 사이에 틈(실선)이 보이지 않도록 이만큼 겹친다

  function setupOverlay() {
    padEl = createOverlay(PAD_ID);
    dimEl = createOverlay(DIM_ID);
    overlaySizeDirty = true;
    padClip = dimClip = '';
    window.addEventListener('resize', onLayoutChange, { passive: true });
    document.addEventListener('scroll', scheduleOverlay, { capture: true, passive: true });
    resizeObserver = new ResizeObserver(onLayoutChange);
    resizeObserver.observe(document.documentElement);
    if (document.body) resizeObserver.observe(document.body);
  }

  function createOverlay(id) {
    const el = document.createElement('div');
    el.id = id;
    el.setAttribute('aria-hidden', 'true');
    document.documentElement.append(el);
    return el;
  }

  function teardownOverlay() {
    cancelAnimationFrame(overlayRaf);
    overlayRaf = 0;
    window.removeEventListener('resize', onLayoutChange);
    document.removeEventListener('scroll', scheduleOverlay, { capture: true });
    resizeObserver?.disconnect();
    resizeObserver = null;
    padEl?.remove();
    dimEl?.remove();
    padEl = dimEl = null;
  }

  function applyDimSettings(s) {
    dimEnabled = s?.dimEnabled ?? dimEnabled;
    dimStrength = Settings ? Settings.normalizeDimStrength(s?.dimStrength ?? dimStrength) : 0.6;
    dimColor = Settings ? Settings.normalizeDimColor(s?.dimColor ?? dimColor) : 'page';
    if (!dimEl) return;
    const base = dimColor === 'black' ? '#000000' : dimBg;
    setStyle(dimEl, 'background-color', `color-mix(in srgb, ${base} ${Math.round(dimStrength * 100)}%, transparent)`);
    overlaySizeDirty = true;
    renderOverlay();
  }

  function applyPadSettings(s) {
    if (Settings) {
      padX = Settings.normalizePad(s?.highlightPadX, padX);
      padY = Settings.normalizePad(s?.highlightPadY, padY);
    }
    renderOverlay();
  }

  // 페이지 CSS의 !important 규칙에도 밀리지 않도록 인라인 !important 로 지정
  function setStyle(el, prop, value) {
    el.style.setProperty(prop, value, 'important');
  }

  // 글 뒤에 깔린 배경색: 화면 폭 대부분을 차지하는 조상 요소의 배경 → 없으면 페이지 캔버스 색
  function detectBackground(el) {
    for (let e = el; e; e = e.parentElement) {
      const big = e === document.body || e === document.documentElement || e.getBoundingClientRect().width >= innerWidth * 0.8;
      if (!big) continue;
      const c = getComputedStyle(e).backgroundColor;
      if (c && c !== 'transparent' && !/,\s*0\)$/.test(c) && !/\/\s*0\)$/.test(c)) return c;
    }
    return 'Canvas';
  }

  function onLayoutChange() {
    overlaySizeDirty = true;
    scheduleOverlay();
  }

  function scheduleOverlay() {
    if (dimEl && !overlayRaf) {
      overlayRaf = requestAnimationFrame(() => {
        overlayRaf = 0;
        if (fontTargetsDirty) updateReadingFontTargets();
        renderOverlay();
      });
    }
  }

  function renderOverlay() {
    if (!dimEl) return;
    const lines = currentFrame ? frameBoxes(currentFrame) : currentRange ? lineBoxes(currentRange) : [];
    const dimOn = dimEnabled && lines.length > 0;
    setStyle(padEl, 'display', lines.length ? 'block' : 'none');
    setStyle(dimEl, 'display', dimOn ? 'block' : 'none');
    if (!lines.length) return;

    if (overlaySizeDirty) {
      // 막 자신이 문서 크기에 끼치는 영향을 빼고 잰다.
      for (const el of [padEl, dimEl]) {
        setStyle(el, 'width', '0px');
        setStyle(el, 'height', '0px');
      }
      const de = document.documentElement;
      overlayW = Math.max(de.scrollWidth, de.clientWidth);
      overlayH = Math.max(de.scrollHeight, de.clientHeight);
      for (const el of [padEl, dimEl]) {
        setStyle(el, 'width', `${overlayW}px`);
        setStyle(el, 'height', `${overlayH}px`);
      }
      overlaySizeDirty = false;
      dimClip = ''; // 바깥 사각형 크기가 바뀌었으니 경로를 다시 쓴다
    }

    // 두 막은 같은 자리(left:0; top:0)에 있으므로 원점이 같다.
    const origin = padEl.getBoundingClientRect();
    const box = (l, t, r, b) => {
      const x = round(l - origin.left);
      const y = round(t - origin.top);
      return `M${x} ${y}H${round(r - origin.left)}V${round(b - origin.top)}H${x}Z`;
    };

    // 요소의 부모를 기준으로 삼아 재생 버튼이나 코드 복사 버튼을 가림막으로 오인하지 않는다.
    const anchor = currentFrame ? currentFrame.parentElement : nodeElement(currentRange.commonAncestorContainer);
    let ring = '';
    let holes = '';
    for (const l of lines) {
      const outer = box(l.left, l.top, l.right, l.bottom);
      holes += outer;
      if (isCovered(l, anchor)) continue;
      ring += outer;
      for (const s of l.slabs) ring += box(s.left, s.top, s.right, s.bottom);
    }

    const pad = ring ? `path(evenodd, "${ring}")` : 'inset(50%)';
    if (pad !== padClip) {
      setStyle(padEl, 'clip-path', pad);
      padClip = pad;
    }
    if (!dimOn) return;
    const dim = `path(evenodd, "M0 0H${overlayW}V${overlayH}H0Z${holes}")`;
    if (dim !== dimClip) {
      setStyle(dimEl, 'clip-path', dim);
      dimClip = dim;
    }
    // 사용자가 직접 스크롤해서 현재 문장이 화면 밖으로 나가면 막을 감춘다 (화면 전체가 흐려 보이지 않도록)
    const onScreen = lines.some((l) => l.bottom > 0 && l.top < innerHeight);
    dimEl.classList.toggle('__lr-away', !onScreen);
  }

  const round = (v) => Math.round(v * 2) / 2;
  const nodeElement = (n) => (n.nodeType === Node.ELEMENT_NODE ? n : n.parentElement);
  const overlapsV = (a, b) =>
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > Math.min(a.bottom - a.top, b.bottom - b.top) * 0.5;

  // 고정 헤더 등에 가려진 줄에는 여백을 칠하지 않는다 (막이 맨 위에 있어서 가림막 위에 테두리만 떠 보이므로).
  function isCovered(l, anchor) {
    if (!anchor) return false;
    const x = (l.left + l.right) / 2;
    const y = (l.top + l.bottom) / 2;
    if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false;
    const hit = document.elementFromPoint(x, y);
    return !!hit && !hit.contains(anchor) && !anchor.contains(hit);
  }

  // Range의 사각형들을 줄 단위로 묶고, 여백을 준 뒤 줄 사이 틈을 메운다.
  // 각 줄은 { left, top, right, bottom: 여백 포함 줄 상자, slabs: 여백 막에서 뚫을 글자 영역 } 이다.
  function lineBoxes(range) {
    const rects = [...range.getClientRects()]
      .filter((r) => r.width > 0.5 && r.height > 0.5)
      .sort((a, b) => a.top - b.top || a.left - b.left);
    const lines = [];
    for (const r of rects) {
      const last = lines[lines.length - 1];
      const overlap = last ? Math.min(last.bottom, r.bottom) - Math.max(last.top, r.top) : 0;
      if (last && overlap > Math.min(last.bottom - last.top, r.height) * 0.5) {
        last.left = Math.min(last.left, r.left);
        last.right = Math.max(last.right, r.right);
        last.top = Math.min(last.top, r.top);
        last.bottom = Math.max(last.bottom, r.bottom);
        last.rects.push(r);
      } else {
        lines.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom, rects: [r] });
      }
    }
    if (!lines.length) return lines;

    // 위아래 여백은 줄 간격(line-height)의 틈을 넘지 않게 한다 (Settings.maxPadY).
    const lh = parseFloat(getComputedStyle(nodeElement(range.startContainer)).lineHeight);
    // 같은 줄에서 문장 바로 앞·뒤에 있는 글자 (앞 문장의 마침표, 다음 문장 첫 글자 등)
    const neighbors = [
      adjacentCharRect(range.startContainer, range.startOffset, -1),
      adjacentCharRect(range.endContainer, range.endOffset, 1),
    ].filter(Boolean);

    for (const l of lines) {
      l.slabs = textSlabs(l.rects);
      const h = l.bottom - l.top;
      const padV = Math.min(padY, Settings ? Settings.maxPadY(lh, h) : 1);
      let padL = padX;
      let padR = padX;
      for (const n of neighbors) {
        if (!overlapsV(n, l)) continue;
        if (n.right <= (l.left + l.right) / 2) padL = Math.min(padL, l.left - n.right - 1);
        else padR = Math.min(padR, n.left - l.right - 1);
      }
      padL = Math.max(0, padL);
      padR = Math.max(0, padR);
      l.left -= padL;
      l.right += padR;
      l.top -= padV;
      l.bottom += padV;
      // 여백 막을 글자 영역 쪽으로 살짝 겹쳐 틈이 생기지 않게 한다 (여백이 없는 쪽은 겹치지 않음)
      const seamY = Math.min(PAD_SEAM, padV);
      for (const s of l.slabs) {
        s.top += seamY;
        s.bottom -= seamY;
      }
      l.slabs[0].left += Math.min(PAD_SEAM, padL);
      l.slabs[l.slabs.length - 1].right -= Math.min(PAD_SEAM, padR);
      delete l.rects;
    }
    for (let i = 0; i + 1 < lines.length; i++) {
      const a = lines[i];
      const b = lines[i + 1];
      if (b.top - a.bottom < a.bottom - a.top) {
        a.bottom = b.top = (a.bottom + b.top) / 2; // 이웃한 줄은 맞닿게 해 줄 사이에 흐린 띠가 생기지 않게
      }
    }
    // 줄 상자가 줄어든 경우(줄끼리 겹칠 만큼 촘촘한 글) 글자 영역도 그 안으로 자른다 → evenodd 가 어긋나지 않게
    for (const l of lines) {
      l.slabs = l.slabs.filter((s) => {
        s.top = Math.max(s.top, l.top);
        s.bottom = Math.min(s.bottom, l.bottom);
        return s.bottom > s.top && s.right > s.left;
      });
    }
    return lines;
  }

  // 그림과 코드 블록의 보이는 영역 둘레에 테두리를 두르고, 흐리게 막에서 그 영역을 뚫는다.
  function frameBoxes(el) {
    const r = frameRect(el);
    if (!r) return [];
    const fx = Math.max(FRAME_MIN, padX);
    const fy = Math.max(FRAME_MIN, padY);
    return [
      {
        left: r.left - fx,
        top: r.top - fy,
        right: r.right + fx,
        bottom: r.bottom + fy,
        slabs: [{ left: r.left + PAD_SEAM, top: r.top + PAD_SEAM, right: r.right - PAD_SEAM, bottom: r.bottom - PAD_SEAM }],
      },
    ];
  }

  // 한 줄의 글자 상자들을 겹치지 않는 x 구간별 [top, bottom] 으로 합친다.
  // (Range.getClientRects 는 요소 상자와 그 안의 글자 상자를 함께 돌려주므로 서로 겹친다 → 그대로 쓰면 evenodd 가 어긋남)
  function textSlabs(rects) {
    const xs = [...new Set(rects.flatMap((r) => [r.left, r.right]))].sort((a, b) => a - b);
    const slabs = [];
    for (let i = 0; i + 1 < xs.length; i++) {
      const left = xs[i];
      const right = xs[i + 1];
      let top = Infinity;
      let bottom = -Infinity;
      for (const r of rects) {
        if (r.left <= left && r.right >= right) {
          top = Math.min(top, r.top);
          bottom = Math.max(bottom, r.bottom);
        }
      }
      if (top >= bottom) continue; // 글자 상자 사이 빈틈 → 여백 색으로 채운다
      const prev = slabs[slabs.length - 1];
      if (prev && prev.right === left && prev.top === top && prev.bottom === bottom) prev.right = right;
      else slabs.push({ left, top, right, bottom });
    }
    return slabs;
  }

  // (node, offset) 에서 dir 방향(-1: 앞, 1: 뒤)으로 처음 만나는, 공백이 아니고 화면에 보이는 글자의 사각형
  function adjacentCharRect(node, offset, dir) {
    if (node.nodeType !== Node.TEXT_NODE) return null;
    const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
    walker.currentNode = node;
    const r = document.createRange();
    let n = node;
    let k = offset;
    for (let hops = 0; n && hops < 6; hops++) {
      const t = n.data;
      for (let i = dir < 0 ? k - 1 : k; i >= 0 && i < t.length; i += dir) {
        if (/\s/.test(t[i])) continue;
        r.setStart(n, i);
        r.setEnd(n, i + 1);
        const rect = [...r.getClientRects()].find((x) => x.width > 0 && x.height > 0);
        if (rect) return rect;
        break; // 보이지 않는 노드(display:none 등) → 다음 노드로
      }
      n = dir < 0 ? walker.previousNode() : walker.nextNode();
      k = dir < 0 ? (n?.data.length ?? 0) : 0;
    }
    return null;
  }

  // ───────────────────────── 문장 인덱싱 ─────────────────────────

  function build() {
    const segmenter = createSegmenter();
    let chunks = collectChunks({ skipAriaHidden: true });
    let result = segmentChunks(chunks, segmenter);
    if (!result.some((s) => !isMedia(s))) {
      // aria-hidden 처리 때문에 아무것도 못 찾는 사이트(모달 잔재 등)를 위한 폴백
      chunks = collectChunks({ skipAriaHidden: false });
      result = segmentChunks(chunks, segmenter);
    }
    sentences = result;
  }

  function createSegmenter() {
    const lang = document.documentElement.lang || undefined;
    try {
      return new Intl.Segmenter(lang, { granularity: 'sentence' });
    } catch {
      return new Intl.Segmenter(undefined, { granularity: 'sentence' });
    }
  }

  // 같은 블록(문단, 제목, li, td …)에 속한 연속 텍스트 노드를 하나의 chunk로 묶는다.
  // 블록 경계와 <br>에서 chunk를 끊어 문장이 블록을 넘어 이어지지 않게 한다.
  // 그림과 <pre>는 하위 노드를 문장으로 나누지 않고 요소 하나를 읽기 단위로 넣는다.
  function collectChunks({ skipAriaHidden }) {
    const root = document.body || document.documentElement;
    const visCache = new Map();
    const blockCache = new Map();
    const preCache = new Map();
    const chunks = [];
    let cur = null;
    let curBlock = null;

    const flush = () => {
      if (cur && /\S/.test(cur.text)) chunks.push(cur);
      cur = null;
      curBlock = null;
    };

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (node.nodeType !== Node.ELEMENT_NODE) return NodeFilter.FILTER_ACCEPT;
        if (
          node.id === HUD_ID ||
          node.id === DIM_ID ||
          node.id === PAD_ID ||
          (skipAriaHidden && node.getAttribute('aria-hidden') === 'true')
        ) {
          return NodeFilter.FILTER_REJECT;
        }
        if (MEDIA_TAGS.has(node.localName) || node.localName === 'pre') return NodeFilter.FILTER_ACCEPT;
        if (SKIP_TAGS.has(node.localName)) return NodeFilter.FILTER_REJECT;
        return node.localName === 'br' ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      },
    });

    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.nodeType === Node.ELEMENT_NODE) {
        if (n.localName !== 'br') {
          // 마지막 자손으로 건너뛰면 다음 nextNode()는 그림이나 코드 블록 다음으로 간다.
          let last = n;
          while (last.lastChild) last = last.lastChild;
          walker.currentNode = last;
          const isPre = n.localName === 'pre';
          const text = isPre && isVisible(n, visCache) ? n.innerText.trim() : '';
          if (isPre ? text : isMediaCandidate(n)) {
            flush();
            chunks.push({ el: n, text });
          }
          continue;
        }
        flush(); // <br>
        continue;
      }
      const parent = n.parentElement;
      if (!parent || !n.data.length || !isVisible(parent, visCache)) continue;

      const block = blockOf(parent, blockCache);
      if (block !== curBlock) {
        flush();
        curBlock = block;
        cur = { nodes: [], starts: [], text: '' };
      }
      // 소스 코드의 줄바꿈은 화면에서 공백으로 렌더링되므로 공백으로 바꾼다.
      // (길이를 유지해 오프셋 매핑이 그대로 맞도록 1:1 치환)
      const data = preservesNewlines(parent, preCache) ? n.data : n.data.replace(/[\r\n\u2028\u2029]/g, ' ');
      cur.nodes.push(n);
      cur.starts.push(cur.text.length);
      cur.text += data;
    }
    flush();
    return chunks;
  }

  function isVisible(el, cache) {
    let v = cache.get(el);
    if (v !== undefined) return v;
    const cs = getComputedStyle(el);
    if (cs.display === 'contents') {
      v = el.parentElement ? isVisible(el.parentElement, cache) : true;
    } else if (cs.display === 'none' || cs.visibility !== 'visible') {
      v = false;
    } else if (el.checkVisibility ? !el.checkVisibility() : !el.getClientRects().length) {
      v = false; // 조상 display:none, content-visibility:hidden 등
    } else {
      const r = el.getBoundingClientRect();
      v = !(r.width < 2 && r.height < 2); // 스크린리더 전용(sr-only) 텍스트
    }
    cache.set(el, v);
    return v;
  }

  function blockOf(el, cache) {
    const chain = [];
    for (let e = el; e; e = e.parentElement) {
      const known = cache.get(e);
      if (known) {
        for (const c of chain) cache.set(c, known);
        return known;
      }
      chain.push(e);
      const d = getComputedStyle(e).display;
      const inlineLike = d.startsWith('inline') || d === 'contents' || d.startsWith('ruby');
      if (!inlineLike) {
        for (const c of chain) cache.set(c, e);
        return e;
      }
    }
    return document.documentElement;
  }

  function preservesNewlines(el, cache) {
    let v = cache.get(el);
    if (v === undefined) {
      const ws = getComputedStyle(el).whiteSpace;
      v = ws.startsWith('pre') || ws === 'break-spaces';
      cache.set(el, v);
    }
    return v;
  }

  function segmentChunks(chunks, segmenter) {
    const out = [];
    const isSpace = (ch) => /\s/.test(ch);
    for (const chunk of chunks) {
      if (chunk.el) {
        const { el, text } = chunk;
        out.push({ el, sn: el, so: 0, en: el, eo: el.childNodes.length, text });
        continue;
      }
      const { text } = chunk;
      for (const { segment, index } of segmenter.segment(text)) {
        let s = index;
        let e = index + segment.length;
        while (s < e && isSpace(text[s])) s++;
        while (e > s && isSpace(text[e - 1])) e--;
        if (e <= s) continue;
        const str = text.slice(s, e);
        if (!/[\p{L}\p{N}]/u.test(str)) continue; // 기호만 있는 조각(•, —, | 등) 제외
        const [sn, so] = locate(chunk, s, false);
        const [en, eo] = locate(chunk, e, true);
        out.push({ sn, so, en, eo, text: str });
      }
    }
    return out;
  }

  // chunk 문자열 오프셋 → (텍스트 노드, 노드 내 오프셋)
  function locate({ nodes, starts }, offset, isEnd) {
    let lo = 0;
    let hi = nodes.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (isEnd ? starts[mid] < offset : starts[mid] <= offset) lo = mid;
      else hi = mid - 1;
    }
    return [nodes[lo], offset - starts[lo]];
  }

  // ───────────────────────── 위치 계산 ─────────────────────────

  function makeRange(s) {
    try {
      const r = document.createRange();
      r.setStart(s.sn, s.so);
      r.setEnd(s.en, s.eo);
      return r;
    } catch {
      return null; // DOM이 바뀌어 노드/오프셋이 무효해진 경우
    }
  }

  const isCodeBlock = (s) => s.el?.localName === 'pre';
  const isMedia = (s) => !!s.el && !isCodeBlock(s);

  function isLargeMedia(r) {
    return Math.min(r.width, r.height) >= MEDIA_MIN_SIDE && r.width * r.height >= MEDIA_MIN_AREA;
  }

  // 아직 안 불러온(지연 로딩) 이미지는 지금 크기가 0 이거나 1px 자리표시자여도 후보로 둔다.
  // 실제 크기는 그 그림으로 이동할 때(rectOf) 다시 보고, 작으면 건너뛴다.
  function isPendingImage(el) {
    return el.localName === 'img' && (!el.complete || el.naturalWidth <= 2 || LAZY_ATTRS.some((a) => el.hasAttribute(a)));
  }

  function isMediaCandidate(el) {
    if (el.checkVisibility && !el.checkVisibility({ visibilityProperty: true })) return false;
    if (isPageChrome(el)) return false; // 사이트 로고·메뉴 아이콘·고정 배너
    return isLargeMedia(el.getBoundingClientRect()) || isPendingImage(el);
  }

  // 요소의 화면 영역에서 overflow:hidden/clip 조상에 잘린 부분을 뺀다.
  // overflow:auto/scroll은 스크롤해서 읽을 수 있으므로 그대로 둔다.
  function frameRect(el) {
    if (!el.isConnected) return null;
    const isPre = el.localName === 'pre';
    let r = el.getBoundingClientRect();
    if (isPre && (!r.width || !r.height)) {
      const range = document.createRange();
      range.selectNodeContents(el);
      r = range.getBoundingClientRect();
    }
    if (!isPre && !isLargeMedia(r)) return null;
    let { left, top, right, bottom } = r;
    for (let e = el.parentElement; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
      const cs = getComputedStyle(e);
      const clipX = cs.overflowX === 'hidden' || cs.overflowX === 'clip';
      const clipY = cs.overflowY === 'hidden' || cs.overflowY === 'clip';
      if (!clipX && !clipY) continue;
      const c = e.getBoundingClientRect();
      if (clipX) {
        left = Math.max(left, c.left);
        right = Math.min(right, c.right);
      }
      if (clipY) {
        top = Math.max(top, c.top);
        bottom = Math.min(bottom, c.bottom);
      }
    }
    const minSide = isPre ? 1 : 8;
    return right - left >= minSide && bottom - top >= minSide ? new DOMRect(left, top, right - left, bottom - top) : null;
  }

  function rectOf(s) {
    if (s.el) return frameRect(s.el);
    if (!s.sn.isConnected || !s.en.isConnected) return null;
    const r = makeRange(s);
    if (!r) return null;
    const b = r.getBoundingClientRect();
    return b.width === 0 && b.height === 0 ? null : b;
  }

  function intersectsViewport(b) {
    return !!b && b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth;
  }

  // 정렬된 sentences에서 pred가 처음 true가 되는 인덱스 (없으면 length)
  function firstIndexWhere(pred) {
    let lo = 0;
    let hi = sentences.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (pred(sentences[mid])) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  }

  function probeAt(node, offset) {
    try {
      const p = document.createRange();
      p.setStart(node, offset);
      p.collapse(true);
      return p;
    } catch {
      return null;
    }
  }

  // (node, offset)을 포함하는 문장의 인덱스. lenient면 문장 사이 공백일 때 다음 문장을 돌려준다.
  function indexAtPoint(node, offset, lenient = false) {
    const probe = probeAt(node, offset);
    if (!probe || !sentences.length) return -1;
    try {
      // 시작점이 probe보다 뒤에 있는 첫 문장 → 그 앞 문장이 후보
      const after = firstIndexWhere((s) => probe.comparePoint(s.sn, s.so) > 0);
      const i = after - 1;
      if (i < 0) return lenient ? 0 : -1;
      if (probe.comparePoint(sentences[i].en, sentences[i].eo) >= 0) return i;
      return lenient && after < sentences.length ? after : -1;
    } catch {
      return -1;
    }
  }

  function inFixedLayer(el) {
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const p = getComputedStyle(e).position;
      if (p === 'fixed' || p === 'sticky') return true;
    }
    return false;
  }

  // 사이트 헤더/메뉴/사이드바/고정 배너 등 본문이 아닌 영역인지
  function isPageChrome(el) {
    if (!el) return true;
    if (el.closest(NAV_SEL)) return true;
    const hf = el.closest('header, footer');
    if (hf && !hf.closest(MAIN_SEL)) return true; // article 안의 header(제목·바이라인)는 본문으로 본다
    return inFixedLayer(el);
  }

  // 드래그로 선택한 글이 있으면 그 시작 문장
  function selectionIndex() {
    const sel = getSelection();
    if (!sel || !sel.rangeCount || sel.isCollapsed) return -1;
    const r = sel.getRangeAt(0);
    return indexAtPoint(r.startContainer, r.startOffset, true);
  }

  // 지금 화면에 보이는 첫 본문 문장을 고른다.
  function findStartIndex() {
    const hasMain = !!document.querySelector(MAIN_SEL);
    let nonMain = -1;
    let chromeIdx = -1;
    let partial = -1;
    let below = -1;
    let above = -1;

    for (let i = 0; i < sentences.length; i++) {
      const b = rectOf(sentences[i]);
      if (!b) continue;
      if (b.top >= innerHeight) {
        if (below < 0) below = i;
        continue;
      }
      if (b.bottom <= 0) {
        above = i;
        continue;
      }
      if (b.right <= 0 || b.left >= innerWidth) continue;
      if (b.top < -2) {
        // 문장 앞부분이 화면 위로 잘려 있음
        if (partial < 0) partial = i;
        continue;
      }
      const el = sentences[i].el ?? sentences[i].sn.parentElement;
      if (isPageChrome(el)) {
        if (chromeIdx < 0) chromeIdx = i;
        continue;
      }
      if (!hasMain || el.closest(MAIN_SEL)) return i;
      if (nonMain < 0) nonMain = i;
    }

    for (const i of [nonMain, chromeIdx, partial, below, above]) if (i >= 0) return i;
    return sentences.length ? 0 : -1;
  }

  // ───────────────────────── 표시 & 이동 ─────────────────────────

  /** @param {boolean} scroll 문장을 읽는 구간(화면 40%~60%)으로 스크롤할지 */
  function show(scroll) {
    const s = sentences[idx];
    const frame = s?.el?.isConnected ? s.el : null;
    const range = s && !s.el ? makeRange(s) : null;
    ensureColorSheet(); // 페이지가 adoptedStyleSheets 를 덮어썼다면 다시 붙인다
    ensureReadingFontSheet();
    highlight.clear();
    if (range) highlight.add(range);
    currentRange = range;
    currentFrame = frame;
    updateHud();
    if (scroll) {
      if (range) scrollToRect(range.getBoundingClientRect(), range.startContainer.parentElement);
      else if (frame) scrollToRect(frameRect(frame) ?? frame.getBoundingClientRect(), frame.parentElement);
    }
    renderOverlay(); // 같은 프레임에 여백·구멍도 옮긴다 (막은 문서 좌표라 이후 smooth scroll 중에도 정렬 유지)
  }

  function move(delta) {
    if (dirty) refresh();
    if (!sentences.length) return;

    // 사용자가 직접 스크롤해서 현재 문장이 화면 밖에 있다면, 지금 보이는 화면에서 다시 시작한다.
    const settled = performance.now() > programmaticScrollUntil;
    if (idx < 0 || (settled && !intersectsViewport(rectOf(sentences[idx])))) {
      idx = findStartIndex();
      show(true);
      rememberPosition();
      return;
    }

    let i = idx + delta;
    // 크기가 0인(실제로 보이지 않는) 문장은 건너뛴다.
    while (i >= 0 && i < sentences.length && !rectOf(sentences[i])) i += delta;
    if (i < 0 || i >= sentences.length) {
      flashHud(delta > 0 ? t('lastSentence') : t('firstSentence'));
      return;
    }
    idx = i;
    show(true);
    rememberPosition();
  }

  // DOM이 바뀐 뒤 인덱스를 다시 만들고, 읽던 위치를 최대한 유지한다.
  function refresh() {
    const prev = idx >= 0 ? sentences[idx] : null;
    build();
    dirty = false;
    idx = -1;
    if (prev && prev.sn.isConnected) {
      const probe = probeAt(prev.sn, prev.so);
      if (probe) {
        try {
          const i = firstIndexWhere((s) => probe.comparePoint(s.sn, s.so) >= 0);
          if (i < sentences.length) idx = i;
        } catch {
          /* 위치를 잃으면 move()가 화면 기준으로 다시 잡는다 */
        }
      }
    }
    updateHud();
  }

  function scrollParentOf(el) {
    const top = document.scrollingElement || document.documentElement;
    for (let e = el; e && e !== top && e !== document.documentElement; e = e.parentElement) {
      const oy = getComputedStyle(e).overflowY;
      if ((oy === 'auto' || oy === 'scroll' || oy === 'overlay') && e.scrollHeight > e.clientHeight + 1) return e;
    }
    return null;
  }

  // 읽는 문장을 화면 높이의 40%~60% 구간(BAND)에 둔다.
  // 구간을 벗어나면 들어오는 쪽 끝으로 옮긴다: 아래로 벗어나면(↓) 문장 위쪽을 40%에, 위로 벗어나면(↑) 문장 아래쪽을 60%에.
  // → 다음 몇 줄은 스크롤 없이 구간 안에서 읽고, 구간 끝에 닿을 때만 한 번에 옮긴다 (문장마다 화면이 움직이지 않게).
  // 구간보다 긴 문장은 첫 부분(구간 높이만큼)을 기준으로 삼고, 화면보다 긴 문장은 위쪽부터 보이게 한다.
  // rect: 문장(또는 그림)의 화면 영역, from: 스크롤 컨테이너를 찾기 시작할 요소
  function scrollToRect(rect, from) {
    const scroller = scrollParentOf(from);
    const el = scroller || document.scrollingElement || document.documentElement;
    let viewTop = 0;
    let viewBottom = innerHeight;
    if (scroller) {
      const c = scroller.getBoundingClientRect();
      viewTop = Math.max(0, c.top);
      viewBottom = Math.min(innerHeight, c.bottom);
    }
    const viewH = viewBottom - viewTop;
    if (viewH <= 0) return;

    // 아직 끝나지 않은 smooth scroll 이 있으면 그 스크롤이 끝난 뒤의 위치로 판단한다 (↓를 빠르게 눌러도 흔들리지 않게)
    const current = el.scrollTop;
    const pending = pendingScroll?.el === el && performance.now() < programmaticScrollUntil;
    const base = pending ? pendingScroll.top : current;
    const top = rect.top - (base - current);

    const bandTop = viewTop + viewH * BAND_TOP;
    const bandBottom = viewTop + viewH * BAND_BOTTOM;
    const fit = (t) => Math.max(viewTop + VIEW_MARGIN, Math.min(t, viewBottom - VIEW_MARGIN - rect.height));
    const landDown = fit(bandTop); // 문장 위쪽을 구간 위 끝에
    const landUp = Math.max(landDown, fit(bandBottom - Math.min(rect.height, bandBottom - bandTop))); // 문장 아래쪽을 구간 아래 끝에

    let land;
    if (top > landUp + 1) land = landDown; // 구간 아래로 벗어남
    else if (top >= landDown - 1) return; // 구간 안
    else land = top + rect.height <= viewTop ? landDown : landUp; // 구간 위로 벗어남 (화면 밖이면 구간 위 끝에)

    const max = Math.max(0, el.scrollHeight - el.clientHeight);
    const target = Math.min(max, Math.max(0, base + top - land));
    if (Math.abs(target - base) < 1) return; // 문서 끝이라 더 움직일 수 없음
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    programmaticScrollUntil = performance.now() + SCROLL_SETTLE_MS;
    pendingScroll = { el, top: target };
    (scroller || window).scrollTo({ top: target, behavior: smooth ? 'smooth' : 'auto' });
  }

  // ───────────────────────── HUD ─────────────────────────

  function createHud() {
    hud = document.createElement('div');
    hud.id = HUD_ID;
    hud.setAttribute('aria-hidden', 'true');
    hudPos = document.createElement('span');
    hudPos.className = '__lr-pos';
    hudKeys = document.createElement('span');
    hudKeys.className = '__lr-keys';
    hudKeys.textContent = HUD_KEYS_TEXT;
    hud.append(hudPos, hudKeys);
    document.documentElement.append(hud);
  }

  function updateHud() {
    if (hudPos) hudPos.textContent = `${idx + 1} / ${sentences.length}`;
  }

  /** @param {'warn' | 'info'} [kind] warn: 빨간 경고, info: 파란 안내 */
  function flashHud(message, kind = 'warn', ms = 1200) {
    if (!hud) return;
    clearTimeout(hudTimer);
    hud.classList.toggle('__lr-flash', kind === 'warn');
    hud.classList.toggle('__lr-info', kind === 'info');
    hudKeys.textContent = message;
    hudTimer = setTimeout(() => {
      hud?.classList.remove('__lr-flash', '__lr-info');
      if (hudKeys) hudKeys.textContent = HUD_KEYS_TEXT;
    }, ms);
  }

  function showTransientMessage(message) {
    const el = document.createElement('div');
    el.id = HUD_ID;
    el.className = '__lr-flash';
    el.textContent = message;
    document.documentElement.append(el);
    setTimeout(() => el.remove(), 2000);
  }

  // ───────────────────────── 이벤트 ─────────────────────────

  function isArrowKeyOwnedByPage(e) {
    if (document.designMode === 'on') return true;
    const t = e.composedPath?.()[0] ?? e.target;
    if (!(t instanceof Element)) return false;
    return t.isContentEditable || !!t.closest(ARROW_WIDGET_SEL);
  }

  function onKeyDown(e) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.isComposing) return;
    if (e.key === 'Escape') {
      deactivate(true);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (isArrowKeyOwnedByPage(e)) return;
      move(e.key === 'ArrowDown' ? 1 : -1);
    } else {
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  // 글·그림·코드 블록을 클릭하면 거기서부터 읽는다. (드래그 선택 중이면 무시)
  function onClick(e) {
    if (e.button !== 0 || !getSelection()?.isCollapsed) return;
    if (e.target instanceof Element && e.target.closest(`#${HUD_ID}`)) return;
    let i = -1;
    const frame = e.target instanceof Element ? e.target.closest(FRAME_SEL) : null;
    if (frame) {
      if (dirty) refresh();
      i = sentences.findIndex((s) => s.el?.contains(frame));
    }
    if (i < 0) {
      const pos = caretAt(e.clientX, e.clientY);
      if (pos && pos.node.nodeType === Node.TEXT_NODE) {
        if (dirty) refresh();
        i = indexAtPoint(pos.node, pos.offset);
      }
    }
    if (i >= 0) {
      idx = i;
      show(false);
      rememberPosition();
    }
    dirty = true; // 클릭으로 펼쳐지는 아코디언 등 페이지 변화를 다음 이동 때 반영
  }

  function caretAt(x, y) {
    if (document.caretPositionFromPoint) {
      const p = document.caretPositionFromPoint(x, y);
      return p && { node: p.offsetNode, offset: p.offset };
    }
    const r = document.caretRangeFromPoint?.(x, y);
    return r && { node: r.startContainer, offset: r.startOffset };
  }

  function onMutations(records) {
    const ours = (n) => (hud && hud.contains(n)) || n === dimEl || n === padEl;
    // 레이아웃이 바뀌었을 수 있으니 여백·흐리게 막의 크기·위치를 다음 프레임에 다시 잰다.
    if (records.some((r) => !ours(r.target))) onLayoutChange();
    if (dirty && (!fontSheet || fontTargetsDirty)) return;
    for (const r of records) {
      if (ours(r.target)) continue;
      const changesText = (list) => Array.from(list).some((n) =>
        !ours(n) && ((n.textContent && /\S/.test(n.textContent)) || hasMedia(n)),
      );
      if (r.type === 'characterData' || changesText(r.addedNodes) || changesText(r.removedNodes)) {
        dirty = true;
        fontTargetsDirty = !!fontSheet;
        return;
      }
    }
  }

  function hasMedia(n) {
    return n.nodeType === Node.ELEMENT_NODE && (MEDIA_TAGS.has(n.localName) || !!n.querySelector(MEDIA_SEL));
  }

  // ───────────────────────── 이어 읽기 ─────────────────────────
  // 사용자가 직접 문장을 옮길 때(↑/↓·클릭)만 저장한다 → 켰다 끄기만 한 페이지는 목록에 남지 않는다.
  // 다시 켤 때는 저장해 둔 문장 텍스트로 위치를 찾는다 (DOM 노드는 새로고침하면 바뀌므로).

  function rememberPosition() {
    if (!resumeEnabled || !Positions || idx < 0) return;
    // 그림에는 저장할 글이 없으므로 바로 앞 문장(없으면 뒤 문장)을 저장한다 → 이어 읽을 때 그 문장 다음이 이 그림
    let i = idx;
    while (i >= 0 && isMedia(sentences[i])) i--;
    if (i < 0) {
      i = idx;
      while (i < sentences.length && isMedia(sentences[i])) i++;
    }
    const s = sentences[i];
    if (!s) return;
    // 주소·제목은 지금 값으로 잡아 둔다 (저장 전에 SPA가 다른 글로 넘어가도 섞이지 않게)
    pendingSave = { href: location.href, title: document.title, text: s.text, index: i, total: sentences.length };
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flushSave, SAVE_DELAY_MS);
  }

  function flushSave() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    const p = pendingSave;
    pendingSave = null;
    if (!p) return;
    const { href, ...entry } = p;
    try {
      Positions.save(href, entry).catch(() => {});
    } catch {
      /* 확장 프로그램이 다시 로드되어 컨텍스트가 사라진 경우 */
    }
  }

  function cancelSave() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    pendingSave = null;
  }

  async function loadSavedPosition() {
    if (!resumeEnabled || !Positions) return null;
    try {
      return await Positions.get(location.href);
    } catch {
      return null;
    }
  }

  // 저장해 둔 문장을 지금 페이지에서 찾는다. 같은 문장이 여러 번 나오면 저장 당시 위치(비율)에 가장 가까운 것.
  function findSavedIndex(saved) {
    const want = Positions.normalizeText(saved.text);
    if (!want) return -1;
    const target = saved.total > 0 ? (saved.index / saved.total) * sentences.length : saved.index;
    const texts = sentences.map((s) => Positions.normalizeText(s.text));
    const nearest = (match) => {
      let best = -1;
      for (let i = 0; i < texts.length; i++) {
        if (match(texts[i], sentences[i]) && (best < 0 || Math.abs(i - target) < Math.abs(best - target))) best = i;
      }
      return best;
    };
    let i = nearest((t) => t === want);
    // 날짜·조회수처럼 문장 일부가 바뀐 경우: 앞부분만 비교
    if (i < 0 && want.length >= 20) {
      const head = want.slice(0, 40);
      i = nearest((t) => t.startsWith(head));
    }
    if (i < 0) {
      // 예전 버전에서 코드 블록의 중간 줄을 저장한 경우 해당 블록을 찾는다.
      i = nearest((_, s) => isCodeBlock(s) && Positions.normalizeText(s.text, Infinity).includes(want));
    }
    return i >= 0 && rectOf(sentences[i]) ? i : -1;
  }

  // 켤 때 시작 문장: 드래그로 선택한 곳 → 저장해 둔 읽던 위치 → 지금 화면의 첫 본문 문장
  function pickStart(saved) {
    const sel = selectionIndex();
    if (sel >= 0) return { index: sel };
    if (saved && !Positions.isDone(saved)) {
      const i = findSavedIndex(saved);
      if (i >= 0) {
        const pct = Math.round(((i + 1) / sentences.length) * 100);
        return { index: i, message: t('resumed', pct), kind: 'info' };
      }
      return { index: findStartIndex(), message: t('resumeNotFound'), kind: 'warn' };
    }
    return { index: findStartIndex() };
  }

  // ───────────────────────── 켜기 / 끄기 ─────────────────────────

  async function activate(settings) {
    if (!globalThis.CSS?.highlights || typeof Highlight !== 'function' || !globalThis.Intl?.Segmenter) {
      showTransientMessage(t('unsupportedBrowser'));
      return false;
    }
    resumeEnabled = settings?.resumeEnabled ?? true;
    const saved = await loadSavedPosition();
    build();
    if (!sentences.length) {
      showTransientMessage(t('noSentences'));
      return false;
    }

    applyColors(settings?.highlightColor);
    highlight = new Highlight();
    CSS.highlights.set(HIGHLIGHT_NAME, highlight);
    setupOverlay(); // HUD보다 먼저 붙여 HUD가 막 위에 오도록
    createHud();

    window.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('click', onClick, true);
    window.addEventListener('pagehide', flushSave); // 탭을 닫거나 다른 페이지로 갈 때 저장 대기분을 바로 쓴다
    globalThis.chrome?.storage?.onChanged?.addListener(onStorageChanged);
    observer = new MutationObserver(onMutations);
    observer.observe(document.documentElement, { childList: true, characterData: true, subtree: true });

    active = true;
    dirty = false;
    applyReadingFont(settings?.readingFont);
    const start = pickStart(saved);
    idx = start.index;
    dimBg = detectBackground(sentences[idx]?.sn.parentElement ?? document.body);
    applyDimSettings(settings);
    applyPadSettings(settings);
    show(true);
    if (start.message) flashHud(start.message, start.kind, 2500);
    return true;
  }

  function deactivate(notifyBackground) {
    if (!active) return;
    flushSave();
    active = false;
    window.removeEventListener('keydown', onKeyDown, true);
    document.removeEventListener('click', onClick, true);
    window.removeEventListener('pagehide', flushSave);
    try {
      globalThis.chrome?.storage?.onChanged?.removeListener(onStorageChanged);
    } catch {
      /* 컨텍스트가 사라진 경우 */
    }
    observer?.disconnect();
    observer = null;
    CSS.highlights.delete(HIGHLIGHT_NAME);
    highlight = null;
    currentRange = null;
    currentFrame = null;
    removeColorSheet();
    clearReadingFont();
    teardownOverlay();
    clearTimeout(hudTimer);
    hud?.remove();
    hud = hudPos = hudKeys = null;
    sentences = [];
    idx = -1;
    if (notifyBackground) {
      try {
        globalThis.chrome?.runtime?.sendMessage?.({ type: 'line-reader:state', active: false })?.catch?.(() => {});
      } catch {
        /* 확장 프로그램이 다시 로드되어 컨텍스트가 사라진 경우 */
      }
    }
  }

  globalThis.__lineReader = {
    version: VERSION,
    /**
     * @param {{highlightColor?: string, dimEnabled?: boolean, dimStrength?: number, dimColor?: 'page' | 'black', resumeEnabled?: boolean, highlightPadX?: number, highlightPadY?: number, readingFont?: {mode: string, name: string}}} [settings]
     * @returns {Promise<boolean> | boolean} 켜졌으면 true (켤 때는 저장된 위치를 읽느라 Promise)
     */
    toggle(settings) {
      if (starting) return starting; // 켜는 도중 한 번 더 눌린 경우는 무시
      if (active) {
        deactivate(false);
        return false;
      }
      starting = activate(settings).finally(() => {
        starting = null;
      });
      return starting;
    },
    isActive: () => active,
  };
})();
