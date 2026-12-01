// Chrome / Edge 拡張機能用の下準備。
// ユーザースクリプト版が使う GM.getValue / GM.setValue / GM.xmlHttpRequest を、
// chrome.storage と裏方（background.js）経由の通信に置き換える。
// このファイルの後ろに toge-nuki-x.user.js の本体がそのまま続く（tools/build-extension.js が結合する）。

/* global chrome */
// eslint-disable-next-line no-var
var GM = {
  getValue(key) {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get(key, (items) => resolve(items ? items[key] : undefined));
      } catch (e) {
        resolve(undefined);
      }
    });
  },

  setValue(key, value) {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.set({ [key]: value }, () => resolve());
      } catch (e) {
        resolve();
      }
    });
  },

  xmlHttpRequest(opts) {
    const fail = (message) => {
      if (opts.onerror) opts.onerror({ error: message });
    };
    try {
      chrome.runtime.sendMessage(
        {
          type: 'toge-fetch',
          url: opts.url,
          method: opts.method || 'GET',
          headers: opts.headers || {},
          body: opts.data,
          timeout: opts.timeout || 30000,
        },
        (res) => {
          if (chrome.runtime.lastError || !res) {
            fail((chrome.runtime.lastError && chrome.runtime.lastError.message) || 'no response');
            return;
          }
          if (res.timeout) {
            if (opts.ontimeout) opts.ontimeout();
            else fail('timeout');
            return;
          }
          if (res.error) {
            fail(res.error);
            return;
          }
          if (opts.onload) opts.onload({ status: res.status, responseText: res.text });
        },
      );
    } catch (e) {
      // 拡張を更新した直後など、古いページからは裏方に話しかけられないことがある
      fail(String((e && e.message) || e));
    }
    return { abort() {} };
  },
};

// ツールバーのボタンが押されたら、ページ側の設定画面を開く
try {
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg && msg.type === 'toge-open-panel') {
      window.dispatchEvent(new CustomEvent('toge:open-panel'));
      sendResponse({ ok: true });
    }
  });
} catch (e) {
  /* 何もしない */
}
