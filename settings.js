// Line Reader — 설정 공용 모듈 (background · popup · content script 공용)
globalThis.LineReaderSettings = (() => {
  const DEFAULTS = Object.freeze({
    highlightColor: '#ffe066',
    dimEnabled: true, // 현재 문장 이외 부분 흐리게
    dimStrength: 0.6, // 0.2 ~ 0.9 (덮는 막의 불투명도)
    dimColor: 'page', // 덮는 막의 색: 'page'(페이지 배경색) | 'black'(검정)
    resumeEnabled: true, // 읽던 위치 자동 저장 + 켤 때 그 위치부터 시작
    highlightPadX: 6, // 하이라이트 좌우 여백(px). 같은 줄 앞뒤 글자를 덮지 않도록 자동으로 줄어든다.
    highlightPadY: 5, // 하이라이트 위아래 여백(px). 줄 간격이 좁으면 이웃 줄을 덮지 않도록 자동으로 줄어든다.
    readingFont: Object.freeze({ mode: 'site', name: '' }),
  });
  const DIM_MIN = 0.2;
  const DIM_MAX = 0.9;
  const PAD_MIN = 0;
  const PAD_MAX = 12;
  const DIM_COLORS = Object.freeze(['page', 'black']);
  const FONT_FAMILIES = Object.freeze({ sans: 'sans-serif', serif: 'serif', mono: 'monospace' });
  const FONT_NAME_MAX = 100;

  // nameKey: 색 이름 문구 키 (i18n.js)
  const PRESETS = Object.freeze([
    { nameKey: 'colorYellow', color: '#ffe066' },
    { nameKey: 'colorGreen', color: '#b2f2bb' },
    { nameKey: 'colorSky', color: '#a5d8ff' },
    { nameKey: 'colorPink', color: '#fcc2d7' },
    { nameKey: 'colorOrange', color: '#ffc078' },
    { nameKey: 'colorPurple', color: '#d0bfff' },
  ]);

  function normalizeColor(c) {
    return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : DEFAULTS.highlightColor;
  }

  function luminance(hex) {
    const ch = (i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * ch(1) + 0.7152 * ch(3) + 0.0722 * ch(5);
  }

  // 배경색에 대해 대비가 더 큰 글자색(검정/흰색)을 고른다.
  function textColorFor(bg) {
    const L = luminance(normalizeColor(bg));
    const DARK = '#111111';
    const darkContrast = (L + 0.05) / (luminance(DARK) + 0.05);
    const lightContrast = 1.05 / (L + 0.05);
    return darkContrast >= lightContrast ? DARK : '#ffffff';
  }

  function normalizeDimStrength(v) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(DIM_MAX, Math.max(DIM_MIN, n)) : DEFAULTS.dimStrength;
  }

  function normalizeDimColor(v) {
    return DIM_COLORS.includes(v) ? v : DEFAULTS.dimColor;
  }

  function normalizePad(v, fallback) {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.min(PAD_MAX, Math.max(PAD_MIN, n)) : fallback;
  }

  function normalizeReadingFont(raw) {
    const mode = typeof raw?.mode === 'string' ? raw.mode : DEFAULTS.readingFont.mode;
    const name = typeof raw?.name === 'string' ? raw.name.trim().slice(0, FONT_NAME_MAX) : '';
    return {
      mode: mode === 'custom' || Object.hasOwn(FONT_FAMILIES, mode) ? mode : DEFAULTS.readingFont.mode,
      name: /[\u0000-\u001f\u007f]/.test(name) ? '' : name,
    };
  }

  function readingFontFamily(raw) {
    const { mode, name } = normalizeReadingFont(raw);
    if (mode === 'custom' && name) return `"${name.replace(/[\\"]/g, '\\$&')}", sans-serif`;
    return FONT_FAMILIES[mode] ?? '';
  }

  // 위아래 여백의 상한: 줄 간격(lineHeight)에서 글자 상자 높이(contentHeight)를 뺀 틈 - 1px.
  // 이웃 줄의 글자 상자를 덮지 않게 한다. line-height: normal(NaN)이면 틈이 거의 없으므로 1px.
  function maxPadY(lineHeight, contentHeight) {
    const gap = (Number.isFinite(lineHeight) ? lineHeight : contentHeight) - contentHeight;
    return gap < 0 ? 0 : Math.max(1, gap - 1);
  }

  function normalize(raw) {
    return {
      highlightColor: normalizeColor(raw.highlightColor),
      dimEnabled: typeof raw.dimEnabled === 'boolean' ? raw.dimEnabled : DEFAULTS.dimEnabled,
      dimStrength: normalizeDimStrength(raw.dimStrength),
      dimColor: normalizeDimColor(raw.dimColor),
      resumeEnabled: typeof raw.resumeEnabled === 'boolean' ? raw.resumeEnabled : DEFAULTS.resumeEnabled,
      highlightPadX: normalizePad(raw.highlightPadX, DEFAULTS.highlightPadX),
      highlightPadY: normalizePad(raw.highlightPadY, DEFAULTS.highlightPadY),
      readingFont: normalizeReadingFont(raw.readingFont),
    };
  }

  async function load() {
    return normalize(await chrome.storage.local.get(DEFAULTS));
  }

  function save(partial) {
    return chrome.storage.local.set(partial);
  }

  return Object.freeze({
    DEFAULTS, PRESETS, DIM_MIN, DIM_MAX, DIM_COLORS, PAD_MIN, PAD_MAX, FONT_NAME_MAX,
    normalizeColor, normalizeDimStrength, normalizeDimColor, normalizePad, maxPadY, normalize, textColorFor, load, save,
    normalizeReadingFont, readingFontFamily,
  });
})();
