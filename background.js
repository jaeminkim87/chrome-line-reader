// Line Reader — service worker
// 단축키(Alt+Shift+R) 또는 팝업의 버튼으로 현재 탭에 리더를 주입하고 켜기/끄기를 토글한다.
importScripts('settings.js', 'i18n.js');

const { t } = globalThis.LineReaderI18n;

const BADGE_COLOR = '#f59f00';
const HINT_COLOR = '#4c6ef5';
const DEFAULT_TITLE = 'Line Reader';
const VERSION = chrome.runtime.getManifest().version;
const HINT_PREFIX = 'resume-hint:'; // storage.session: 목록에서 연 탭 → 로드가 끝나면 "이어" 배지 표시

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== 'toggle-reader') return;
  const tabId = tab?.id ?? (await chrome.tabs.query({ active: true, currentWindow: true }))[0]?.id;
  if (tabId != null) toggleReader(tabId);
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  switch (msg?.type) {
    // 콘텐츠 스크립트가 스스로 꺼졌을 때(Esc)
    case 'line-reader:state':
      if (sender.tab?.id != null) setBadge(sender.tab.id, msg.active);
      return false;
    // 팝업 → 상태 조회 / 토글
    case 'line-reader:get-state':
      getState(msg.tabId).then(sendResponse);
      return true;
    case 'line-reader:toggle':
      toggleReader(msg.tabId).then(sendResponse);
      return true;
    // 읽던 글 목록 → 새 탭으로 열기
    case 'line-reader:open-entry':
      openEntry(msg.url).then(sendResponse, () => sendResponse(false));
      return true;
    default:
      return false;
  }
});

// 페이지 이동 시 콘텐츠 스크립트가 사라지므로 배지를 초기화한다.
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === 'loading') setBadge(tabId, false);
  else if (changeInfo.status === 'complete') showResumeHint(tabId);
});

// activeTab 권한만 쓰므로 사용자가 그 탭에서 직접 켜기 전에는 스크립트를 넣을 수 없다.
// 대신 목록에서 연 탭의 아이콘에 "이어" 배지를 띄워, 켜면 읽던 위치부터 시작한다는 것을 알린다.
async function openEntry(url) {
  if (typeof url !== 'string' || !/^(https?|file):/i.test(url)) return false;
  const tab = await chrome.tabs.create({ url });
  if (tab.id != null) await chrome.storage.session.set({ [HINT_PREFIX + tab.id]: true });
  return true;
}

async function showResumeHint(tabId) {
  const key = HINT_PREFIX + tabId;
  const got = await chrome.storage.session.get(key).catch(() => ({}));
  if (!got[key]) return;
  await chrome.storage.session.remove(key).catch(() => {});
  chrome.action.setBadgeBackgroundColor({ tabId, color: HINT_COLOR }).catch(() => {});
  chrome.action.setBadgeText({ tabId, text: t('badgeResume') }).catch(() => {});
  chrome.action.setTitle({ tabId, title: `${DEFAULT_TITLE} — ${t('actionResumeTitle')}` }).catch(() => {});
}

/** @returns {Promise<'on' | 'off' | 'unavailable'>} */
async function getState(tabId) {
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => globalThis.__lineReader?.isActive?.() ?? false,
    });
    return result ? 'on' : 'off';
  } catch {
    return 'unavailable';
  }
}

/** @returns {Promise<'on' | 'off' | 'unavailable'>} */
async function toggleReader(tabId) {
  const target = { tabId };
  try {
    const [{ result: loaded }] = await chrome.scripting.executeScript({
      target,
      func: (v) => globalThis.__lineReader?.version === v,
      args: [VERSION],
    });

    if (!loaded) {
      await chrome.scripting.insertCSS({ target, files: ['content.css'] });
      await chrome.scripting.insertCSS({ target, files: ['reading-font.css'], origin: 'USER' });
      await chrome.scripting.executeScript({ target, files: ['settings.js', 'positions.js', 'i18n.js', 'content.js'] });
    }

    const settings = await LineReaderSettings.load();
    // 켤 때는 저장된 위치를 읽느라 Promise를 돌려주며, executeScript가 끝날 때까지 기다린다.
    const [{ result: active }] = await chrome.scripting.executeScript({
      target,
      func: (s) => globalThis.__lineReader.toggle(s),
      args: [settings],
    });
    setBadge(tabId, active);
    return active ? 'on' : 'off';
  } catch (err) {
    // chrome://, 웹스토어, PDF 뷰어 등 스크립트 주입이 불가능한 페이지
    console.warn('[Line Reader] 이 페이지에서는 실행할 수 없습니다:', err);
    chrome.action.setBadgeBackgroundColor({ tabId, color: '#868e96' }).catch(() => {});
    chrome.action.setBadgeText({ tabId, text: '✕' }).catch(() => {});
    setTimeout(() => chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {}), 1500);
    return 'unavailable';
  }
}

function setBadge(tabId, active) {
  chrome.action.setBadgeBackgroundColor({ tabId, color: BADGE_COLOR }).catch(() => {});
  chrome.action.setBadgeText({ tabId, text: active ? 'ON' : '' }).catch(() => {});
  chrome.action.setTitle({ tabId, title: DEFAULT_TITLE }).catch(() => {});
}
