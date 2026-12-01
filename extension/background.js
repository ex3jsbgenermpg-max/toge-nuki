// トゲ抜き for X v0.3.0（Chrome / Edge 拡張機能版）
// このファイルは tools/build-extension.js が toge-nuki-x.user.js から自動生成します。直接編集しないでください。

// トゲ抜き for X：裏方（service worker）
// ページ側から頼まれた通信を代わりに行う。通信先は Gemini API だけに限定する。

/* global chrome */
const ALLOWED_PREFIX = 'https://generativelanguage.googleapis.com/';

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.type !== 'toge-fetch') return false;
  if (typeof msg.url !== 'string' || !msg.url.startsWith(ALLOWED_PREFIX)) {
    sendResponse({ error: '許可されていない通信先です' });
    return false;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(Number(msg.timeout) || 30000, 60000));
  const isGet = msg.method === 'GET';
  fetch(msg.url, {
    method: isGet ? 'GET' : 'POST',
    headers: msg.headers || {},
    body: isGet ? undefined : msg.body,
    credentials: 'omit',
    signal: controller.signal,
  })
    .then(async (r) => sendResponse({ status: r.status, text: await r.text() }))
    .catch((e) =>
      sendResponse(e && e.name === 'AbortError' ? { timeout: true } : { error: String((e && e.message) || e) }),
    )
    .finally(() => clearTimeout(timer));
  return true; // 非同期で返事をする
});

// ツールバーのボタン：Xを開いていれば設定画面を開き、そうでなければXを開く
chrome.action.onClicked.addListener(async (tab) => {
  try {
    await chrome.tabs.sendMessage(tab.id, { type: 'toge-open-panel' });
  } catch (e) {
    chrome.tabs.create({ url: 'https://x.com/' });
  }
});
