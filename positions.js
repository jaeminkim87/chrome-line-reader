// Line Reader — 읽던 위치(이어 읽기) 저장소 (popup · list · content script 공용)
// 페이지마다 chrome.storage.local 에 `pos:<정규화한 URL>` 키로 한 항목씩 저장한다.
// 한 키에 모아 두지 않는 이유: 여러 탭이 동시에 저장해도 서로의 항목을 덮어쓰지 않게 하려고.
globalThis.LineReaderPositions = (() => {
  const PREFIX = 'pos:';
  const MAX_ENTRIES = 200;
  const MAX_TEXT = 300;
  const MAX_TITLE = 200;
  // 같은 글이라도 공유 경로에 따라 붙는 추적용 파라미터는 주소 비교에서 뺀다.
  const TRACKING_PARAM = /^(utm_\w+|fbclid|gclid|dclid|msclkid|mc_cid|mc_eid|igshid|yclid|_ga|ref_src)$/i;

  const area = globalThis.chrome?.storage?.local ?? localArea();

  /** @returns {string | null} 저장 키로 쓸 주소. 저장할 수 없는 주소(chrome:// 등)면 null */
  function normalizeUrl(href) {
    let u;
    try {
      u = new URL(href);
    } catch {
      return null;
    }
    if (!['http:', 'https:', 'file:'].includes(u.protocol)) return null;
    for (const k of [...u.searchParams.keys()]) {
      if (TRACKING_PARAM.test(k)) u.searchParams.delete(k);
    }
    // '#/post/12', '#!/…' 처럼 해시로 화면을 바꾸는 사이트만 해시를 주소의 일부로 본다.
    if (!/^#[!/]/.test(u.hash)) u.hash = '';
    return u.href;
  }

  function keyOf(href) {
    const url = normalizeUrl(href);
    return url ? PREFIX + url : null;
  }

  const isKey = (k) => typeof k === 'string' && k.startsWith(PREFIX);

  function normalizeText(t, limit = MAX_TEXT) {
    return String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, limit);
  }

  /** 끝까지 읽었으면 1 */
  function progressOf(e) {
    return e?.total > 0 ? Math.min(1, Math.max(0, (e.index + 1) / e.total)) : 0;
  }

  function isDone(e) {
    return e?.total > 0 && e.index >= e.total - 1;
  }

  async function get(href) {
    const key = keyOf(href);
    if (!key) return null;
    const got = await area.get(key);
    return got[key] ? { key, ...got[key] } : null;
  }

  /** @param {{ title: string, text: string, index: number, total: number }} entry */
  async function save(href, entry) {
    const key = keyOf(href);
    if (!key) return;
    const existed = key in (await area.get(key));
    await area.set({
      [key]: {
        url: key.slice(PREFIX.length),
        title: String(entry.title ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE),
        text: normalizeText(entry.text),
        index: entry.index,
        total: entry.total,
        savedAt: Date.now(),
      },
    });
    if (!existed) await prune();
  }

  /** 최근에 저장한 순서 */
  async function list() {
    const all = await area.get(null);
    return Object.entries(all)
      .filter(([k, v]) => isKey(k) && v && typeof v === 'object')
      .map(([key, v]) => ({ key, ...v }))
      .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  }

  function remove(keys) {
    return area.remove(keys);
  }

  /** 지운 항목 되살리기 (list()가 돌려준 모양 그대로) */
  function restore(entries) {
    const obj = {};
    for (const { key, ...v } of entries) if (isKey(key)) obj[key] = v;
    return area.set(obj);
  }

  async function prune() {
    const items = await list();
    if (items.length > MAX_ENTRIES) await area.remove(items.slice(MAX_ENTRIES).map((e) => e.key));
  }

  // 확장 프로그램 밖(test/demo.html)에서 돌릴 때 쓰는 localStorage 대체 저장소
  function localArea() {
    const NS = '__lineReader:';
    const ls = () => {
      try {
        return globalThis.localStorage ?? null;
      } catch {
        return null;
      }
    };
    const read = (k) => {
      try {
        return JSON.parse(ls()?.getItem(NS + k) ?? 'null');
      } catch {
        return null;
      }
    };
    return {
      async get(keys) {
        const s = ls();
        const out = {};
        if (!s) return out;
        const names =
          keys == null ? Object.keys(s).filter((k) => k.startsWith(NS)).map((k) => k.slice(NS.length)) : [].concat(keys);
        for (const k of names) {
          const v = read(k);
          if (v != null) out[k] = v;
        }
        return out;
      },
      async set(obj) {
        for (const [k, v] of Object.entries(obj)) ls()?.setItem(NS + k, JSON.stringify(v));
      },
      async remove(keys) {
        for (const k of [].concat(keys)) ls()?.removeItem(NS + k);
      },
    };
  }

  return Object.freeze({
    PREFIX, MAX_ENTRIES,
    normalizeUrl, keyOf, isKey, normalizeText, progressOf, isDone,
    get, save, list, remove, restore,
  });
})();
