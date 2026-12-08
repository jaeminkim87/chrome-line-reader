// Line Reader — 읽던 글 목록 (이어 읽기 항목 관리)
const S = globalThis.LineReaderSettings;
const P = globalThis.LineReaderPositions;
const { t, localize, locale } = globalThis.LineReaderI18n;
const ext = globalThis.chrome?.runtime?.id ? globalThis.chrome : null; // 확장 밖에서 열면(개발용) null
const $ = (id) => document.getElementById(id);

const FILTERS = {
  all: () => true,
  reading: (e) => !P.isDone(e),
  done: (e) => P.isDone(e),
};
const TOAST_MS = 6000;
const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
const fullDate = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });

let items = [];
let filter = 'all';
let query = '';
let undoBuffer = null;
let toastTimer = 0;
let reloadTimer = 0;

main();

async function main() {
  localize();
  bind();
  const [settings, commands] = await Promise.all([
    S.load().catch(() => S.DEFAULTS),
    ext?.commands?.getAll?.().catch(() => []) ?? [],
  ]);
  document.documentElement.style.setProperty('--hl-bg', settings.highlightColor);
  renderResumeBanner(settings.resumeEnabled);
  const shortcut = commands.find((c) => c.name === 'toggle-reader')?.shortcut;
  if (shortcut) $('shortcut').textContent = shortcut;

  await reload();
  // 다른 탭에서 읽는 동안 저장된 위치, 팝업에서 바꾼 설정을 바로 반영한다.
  ext?.storage?.onChanged?.addListener(onStorageChanged);
}

function bind() {
  $('search').addEventListener('input', (e) => {
    query = e.target.value.trim().toLowerCase();
    render();
  });

  for (const chip of document.querySelectorAll('.chip')) {
    chip.addEventListener('click', () => {
      filter = chip.dataset.filter;
      for (const c of document.querySelectorAll('.chip')) c.setAttribute('aria-pressed', String(c === chip));
      render();
    });
  }

  $('clear').addEventListener('click', () => removeEntries(visibleItems()));
  $('undo').addEventListener('click', undo);
  $('enable-resume').addEventListener('click', () => {
    S.save({ resumeEnabled: true }).catch(() => {});
    renderResumeBanner(true);
  });
  $('list').addEventListener('click', onListClick);

  // '/' 로 검색창에 포커스
  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target instanceof Element && e.target.closest('input, textarea')) return;
    e.preventDefault();
    $('search').focus();
  });
}

function onStorageChanged(changes, area) {
  if (area !== 'local') return;
  if (changes.resumeEnabled) renderResumeBanner(changes.resumeEnabled.newValue !== false);
  if (changes.highlightColor) document.documentElement.style.setProperty('--hl-bg', S.normalizeColor(changes.highlightColor.newValue));
  if (Object.keys(changes).some(P.isKey)) {
    clearTimeout(reloadTimer);
    reloadTimer = setTimeout(reload, 150);
  }
}

async function reload() {
  items = await P.list().catch(() => []);
  render();
}

function visibleItems() {
  return items.filter(FILTERS[filter]).filter((e) => !query || matches(e, query));
}

function matches(e, q) {
  return [e.title, e.url, e.text].some((s) => String(s ?? '').toLowerCase().includes(q));
}

// ── 그리기 ──

function render({ focusIndex = -1 } = {}) {
  const visible = visibleItems();

  $('total').textContent = items.length ? t('total', items.length) : '';
  for (const [name, pred] of Object.entries(FILTERS)) {
    document.querySelector(`[data-count="${name}"]`).textContent = String(items.filter(pred).length);
  }

  const list = $('list');
  list.replaceChildren(...visible.map(renderItem));

  const empty = $('empty');
  empty.hidden = visible.length > 0;
  if (!items.length) {
    $('empty-title').textContent = t('emptyTitle');
    $('empty-body').textContent = t('emptyBody');
  } else if (!visible.length) {
    $('empty-title').textContent = query ? t('noResultsTitle') : t('noMatchTitle');
    $('empty-body').textContent = query ? t('noResultsBody') : '';
  }

  const clear = $('clear');
  const filtered = filter !== 'all' || !!query;
  clear.textContent = filtered ? t('clearShown', visible.length) : t('clearAll');
  clear.disabled = visible.length === 0;

  // 삭제 버튼으로 지웠을 때 키보드 포커스를 다음 항목으로 옮긴다.
  if (focusIndex >= 0) {
    const dels = list.querySelectorAll('.del');
    (dels[Math.min(focusIndex, dels.length - 1)] ?? $('search')).focus();
  }
}

function renderItem(e) {
  const done = P.isDone(e);
  const pct = Math.round(P.progressOf(e) * 100);
  const host = hostOf(e.url);
  const title = e.title || e.url;

  const li = el('li', 'item');
  if (done) li.classList.add('done');

  const a = el('a', 'open');
  a.href = e.url;
  a.dataset.url = e.url;
  a.title = e.url;
  const meta = el('span', 'meta', `${host} · ${relTime(e.savedAt)}`);
  meta.title = e.savedAt ? fullDate.format(e.savedAt) : '';
  a.append(el('span', 'title', title), meta);
  if (e.text) a.append(el('span', 'snippet', e.text));

  const progress = el('div', 'progress');
  progress.setAttribute('aria-label', done ? t('done') : t('percentRead', pct));
  const bar = el('span', 'bar');
  bar.style.setProperty('--p', `${pct}%`);
  progress.append(bar, el('span', 'pct', done ? t('done') : `${pct}%`));

  const del = el('button', 'del', '×');
  del.type = 'button';
  del.dataset.key = e.key;
  del.title = t('removeTitle');
  del.setAttribute('aria-label', t('removeLabel', title));

  li.append(a, progress, del);
  return li;
}

function el(tag, className, text) {
  const n = document.createElement(tag);
  n.className = className;
  if (text != null) n.textContent = text;
  return n;
}

function hostOf(url) {
  try {
    const u = new URL(url);
    return u.host || u.protocol.replace(':', '');
  } catch {
    return url;
  }
}

function relTime(t) {
  if (!t) return '';
  const diff = (t - Date.now()) / 1000;
  const abs = Math.abs(diff);
  if (abs < 60) return t('justNow');
  const units = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];
  for (const [unit, sec] of units) {
    if (abs >= sec) return rtf.format(Math.round(diff / sec), unit);
  }
  return '';
}

function renderResumeBanner(enabled) {
  $('off-banner').hidden = enabled !== false;
}

// ── 동작 ──

async function onListClick(e) {
  const del = e.target.closest('.del');
  if (del) {
    const entry = items.find((x) => x.key === del.dataset.key);
    const index = [...$('list').querySelectorAll('.del')].indexOf(del);
    if (entry) await removeEntries([entry], { focusIndex: index });
    return;
  }

  // 보통 클릭: 새 탭으로 열고 그 탭 아이콘에 "이어" 배지를 띄운다. (Ctrl/⌘/가운데 클릭은 브라우저 기본 동작)
  const a = e.target.closest('a.open');
  if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  const opened = await ext?.runtime.sendMessage({ type: 'line-reader:open-entry', url: a.dataset.url }).catch(() => false);
  if (!opened) window.open(a.dataset.url, '_blank', 'noopener');
}

async function removeEntries(entries, { focusIndex = -1 } = {}) {
  if (!entries.length) return;
  await P.remove(entries.map((e) => e.key));
  undoBuffer = entries;
  showToast(t('deleted', entries.length));
  items = items.filter((x) => !entries.includes(x));
  render({ focusIndex });
}

async function undo() {
  if (!undoBuffer) return;
  const entries = undoBuffer;
  undoBuffer = null;
  hideToast();
  await P.restore(entries);
  await reload();
}

function showToast(message) {
  clearTimeout(toastTimer);
  $('toast-text').textContent = message;
  $('toast').hidden = false;
  toastTimer = setTimeout(hideToast, TOAST_MS);
}

function hideToast() {
  clearTimeout(toastTimer);
  $('toast').hidden = true;
  undoBuffer = null;
}
