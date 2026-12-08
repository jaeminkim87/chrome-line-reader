// Line Reader — 설정 팝업
const S = globalThis.LineReaderSettings;
const P = globalThis.LineReaderPositions;
const { t, localize } = globalThis.LineReaderI18n;
const $ = (id) => document.getElementById(id);

const STATUS_KEYS = { on: 'statusOn', off: 'statusOff', unavailable: 'statusUnavailable', loading: 'statusLoading' };

let tabId = null;
let currentState = 'loading';
let currentColor = S.DEFAULTS.highlightColor;
let dim = { dimEnabled: S.DEFAULTS.dimEnabled, dimStrength: S.DEFAULTS.dimStrength, dimColor: S.DEFAULTS.dimColor };
let resumeEnabled = S.DEFAULTS.resumeEnabled;
let pad = { highlightPadX: S.DEFAULTS.highlightPadX, highlightPadY: S.DEFAULTS.highlightPadY };
let saved = null; // 이 탭 페이지에 저장된 읽던 위치

main();

async function main() {
  localize();
  renderSwatches();
  bindControls();

  const [settings, [tab], commands] = await Promise.all([
    S.load(),
    chrome.tabs.query({ active: true, currentWindow: true }),
    chrome.commands.getAll(),
  ]);

  setColor(settings.highlightColor, { save: false });
  renderReadingFont(settings.readingFont);
  $('font-name').maxLength = S.FONT_NAME_MAX;
  $('reading-font').disabled = false;
  setPad(settings, { save: false });
  setDim(settings, { save: false });
  setResume(settings.resumeEnabled, { save: false });
  $('shortcut').textContent = commands.find((c) => c.name === 'toggle-reader')?.shortcut || t('shortcutUnset');

  tabId = tab?.id ?? null;
  // 팝업을 연 탭은 activeTab 권한으로 주소(tab.url)를 볼 수 있다.
  const [state, entry, items] = await Promise.all([
    tabId == null ? 'unavailable' : chrome.runtime.sendMessage({ type: 'line-reader:get-state', tabId }),
    tab?.url ? P.get(tab.url).catch(() => null) : null,
    P.list().catch(() => []),
  ]);
  saved = entry;
  $('list-count').textContent = String(items.length);
  renderState(state);
}

// ── 켜기/끄기 ──

function renderState(state) {
  currentState = state;
  const status = $('status');
  status.dataset.state = state;
  status.textContent = STATUS_KEYS[state] ? t(STATUS_KEYS[state]) : state;

  // 꺼져 있고 이 페이지에 읽던 위치가 있으면 버튼이 "이어 읽기"가 된다 (켜면 콘텐츠 스크립트가 그 위치로 이동).
  const canResume = state === 'off' && resumeEnabled && saved && !P.isDone(saved);
  const btn = $('toggle');
  btn.dataset.state = state;
  btn.disabled = state === 'unavailable';
  btn.textContent =
    state === 'on' ? t('toggleOff') : canResume ? t('toggleResume', Math.round(P.progressOf(saved) * 100)) : t('toggleOn');
  $('unavailable').hidden = state !== 'unavailable';

  const note = $('resume-note');
  note.hidden = !canResume;
  note.textContent = canResume ? `“${saved.text}”` : '';
  note.title = canResume ? saved.text : '';
}

async function onToggle() {
  $('toggle').disabled = true;
  const state = await chrome.runtime.sendMessage({ type: 'line-reader:toggle', tabId });
  if (state === 'on') {
    window.close(); // 팝업이 닫혀야 ↑/↓ 키 입력이 페이지로 간다
    return;
  }
  renderState(state);
}

// ── 색상 ──

function renderSwatches() {
  const wrap = $('swatches');
  for (const { nameKey, color } of S.PRESETS) {
    const name = t(nameKey);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.dataset.color = color;
    b.title = name;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-label', name);
    b.style.setProperty('--c', color);
    b.addEventListener('click', () => setColor(color));
    wrap.append(b);
  }
}

function bindControls() {
  $('toggle').addEventListener('click', onToggle);
  $('reset').addEventListener('click', () => setColor(S.DEFAULTS.highlightColor));
  $('reading-font').addEventListener('change', () => {
    const font = saveReadingFont();
    renderReadingFont(font);
    if (font.mode === 'custom') $('font-name').focus();
  });
  $('font-name').addEventListener('input', () => previewReadingFont(saveReadingFont()));

  // 색조 슬라이더: 하이라이트에 어울리는 밝은 색(채도 100%, 명도 75%)을 만든다.
  $('hue').addEventListener('input', (e) => setColor(hslToHex(Number(e.target.value), 100, 75), { fromHue: true }));

  const hex = $('hex');
  hex.addEventListener('input', () => {
    let v = hex.value.trim();
    if (v && !v.startsWith('#')) v = `#${v}`;
    const ok = /^#[0-9a-f]{6}$/i.test(v);
    hex.parentElement.classList.toggle('invalid', !ok && v.length > 1);
    if (ok) setColor(v, { fromHex: true });
  });
  hex.addEventListener('blur', () => {
    hex.value = currentColor;
    hex.parentElement.classList.remove('invalid');
  });

  $('pad-x').addEventListener('input', (e) => setPad({ highlightPadX: Number(e.target.value) }));
  $('pad-y').addEventListener('input', (e) => setPad({ highlightPadY: Number(e.target.value) }));
  $('pad-reset').addEventListener('click', () =>
    setPad({ highlightPadX: S.DEFAULTS.highlightPadX, highlightPadY: S.DEFAULTS.highlightPadY }),
  );

  $('dim-enabled').addEventListener('change', (e) => setDim({ dimEnabled: e.target.checked }));
  $('dim-strength').addEventListener('input', (e) => setDim({ dimStrength: Number(e.target.value) / 100 }));
  $('dim-color').addEventListener('change', (e) => setDim({ dimColor: e.target.value }));

  $('resume-enabled').addEventListener('change', (e) => setResume(e.target.checked));
  $('open-list').addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('list.html') });
    window.close();
  });

  $('shortcuts-link').addEventListener('click', (e) => {
    e.preventDefault();
    chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
  });
}

function renderReadingFont(font) {
  $('reading-font').value = font.mode;
  $('custom-font').hidden = font.mode !== 'custom';
  $('font-name').value = font.name;
  previewReadingFont(font);
}

function previewReadingFont(font) {
  document.querySelector('.preview').style.setProperty('--preview-font', S.readingFontFamily(font));
  renderPreviewPad();
}

function saveReadingFont() {
  const font = S.normalizeReadingFont({ mode: $('reading-font').value, name: $('font-name').value });
  S.save({ readingFont: font });
  return font;
}

function setColor(color, { save = true, fromHue = false, fromHex = false } = {}) {
  currentColor = S.normalizeColor(color);
  const root = document.documentElement.style;
  root.setProperty('--hl-bg', currentColor);
  root.setProperty('--hl-fg', S.textColorFor(currentColor));

  for (const b of $('swatches').children) {
    b.setAttribute('aria-checked', String(b.dataset.color === currentColor));
  }
  if (!fromHex) $('hex').value = currentColor;
  if (!fromHue) $('hue').value = String(hueOf(currentColor));
  $('reset').hidden = currentColor === S.DEFAULTS.highlightColor;

  // 저장하면 켜져 있는 탭의 콘텐츠 스크립트가 storage.onChanged 로 즉시 반영한다.
  if (save) S.save({ highlightColor: currentColor });
}

// 슬라이더 왼쪽(선택된 구간)을 강조색으로 칠한다
function paintRange(slider) {
  const fill = ((Number(slider.value) - Number(slider.min)) / (Number(slider.max) - Number(slider.min))) * 100;
  slider.style.setProperty('--fill', `${fill}%`);
}

// ── 하이라이트 여백 ──

function setPad(partial, { save = true } = {}) {
  pad = {
    highlightPadX: S.normalizePad(partial.highlightPadX ?? pad.highlightPadX, S.DEFAULTS.highlightPadX),
    highlightPadY: S.normalizePad(partial.highlightPadY ?? pad.highlightPadY, S.DEFAULTS.highlightPadY),
  };
  for (const [key, id] of [['highlightPadX', 'pad-x'], ['highlightPadY', 'pad-y']]) {
    const slider = $(id);
    slider.value = String(pad[key]);
    paintRange(slider);
    $(`${id}-value`).textContent = `${pad[key]}px`;
  }
  $('pad-reset').hidden =
    pad.highlightPadX === S.DEFAULTS.highlightPadX && pad.highlightPadY === S.DEFAULTS.highlightPadY;
  renderPreviewPad();

  // 저장하면 켜져 있는 탭의 콘텐츠 스크립트가 storage.onChanged 로 즉시 반영한다.
  if (save) {
    const changed = {};
    if ('highlightPadX' in partial) changed.highlightPadX = pad.highlightPadX;
    if ('highlightPadY' in partial) changed.highlightPadY = pad.highlightPadY;
    S.save(changed);
  }
}

// 미리보기도 페이지와 같은 규칙으로 위아래 여백을 줄 간격 안으로 줄인다.
function renderPreviewPad() {
  const root = document.documentElement.style;
  const preview = document.querySelector('.preview');
  const ctxRect = preview.querySelector('.ctx').getClientRects()[0];
  const lh = parseFloat(getComputedStyle(preview).lineHeight);
  const y = ctxRect ? Math.min(pad.highlightPadY, S.maxPadY(lh, ctxRect.height)) : pad.highlightPadY;
  root.setProperty('--pv-pad-x', `${pad.highlightPadX}px`);
  root.setProperty('--pv-pad-y', `${y}px`);
}

// ── 주변 흐리게 ──

function setDim(partial, { save = true } = {}) {
  const next = {
    dimEnabled: partial.dimEnabled ?? dim.dimEnabled,
    dimStrength: S.normalizeDimStrength(partial.dimStrength ?? dim.dimStrength),
    dimColor: S.normalizeDimColor(partial.dimColor ?? dim.dimColor),
  };
  dim = next;

  const pct = Math.round(next.dimStrength * 100);
  const slider = $('dim-strength');
  $('dim-enabled').checked = next.dimEnabled;
  slider.disabled = !next.dimEnabled;
  slider.value = String(pct);
  paintRange(slider);
  $('dim-value').textContent = `${pct}%`;
  for (const radio of $('dim-color').querySelectorAll('input')) {
    radio.checked = radio.value === next.dimColor;
    radio.disabled = !next.dimEnabled;
  }
  // 미리보기: 막이 배경색(또는 검정)으로 pct% 만큼 덮는 것과 같은 효과
  document.documentElement.style.setProperty('--pv-dim', `${next.dimEnabled ? pct : 0}%`);
  document.querySelector('.preview').dataset.dimColor = next.dimColor;

  if (save) {
    const changed = {};
    if ('dimEnabled' in partial) changed.dimEnabled = next.dimEnabled;
    if ('dimStrength' in partial) changed.dimStrength = next.dimStrength;
    if ('dimColor' in partial) changed.dimColor = next.dimColor;
    S.save(changed);
  }
}

// ── 이어 읽기 ──

function setResume(enabled, { save = true } = {}) {
  resumeEnabled = enabled !== false;
  $('resume-enabled').checked = resumeEnabled;
  if (currentState !== 'loading') renderState(currentState);
  if (save) S.save({ resumeEnabled });
}

function hslToHex(h, s, l) {
  s /= 100;
  l /= 100;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    const v = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(v * 255).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

function hueOf(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return 0;
  let h;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return Math.round((h * 60 + 360) % 360);
}
