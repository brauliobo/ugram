const fs = require('node:fs');
const path = require('node:path');
const {resolveCrossWorkspaceLink} = require('../serviceNavigation');
const {
  getServicePartition,
  getUsableWebContents,
  isExternalMode,
  isWebContentsUsable,
  makeViewKey
} = require('../multimodalConstants');

function createCrossLinkRouter({
  views,
  session,
  accountsStorePath,
  resolveAccountId,
  focusWorkspace,
  getWebContents
}) {
  async function isServiceLoggedIn(mode, accountId) {
    if(mode === 'telegram') {
      return true;
    }
    if(!isExternalMode(mode)) {
      return false;
    }
    const resolvedAccountId = resolveAccountId(mode, accountId);
    const viewKey = makeViewKey(mode, resolvedAccountId);
    const existingView = views.get(viewKey);
    const existingWc = getUsableWebContents(existingView);
    if(existingWc) {
      const currentUrl = String(existingWc.getURL?.() || '').toLowerCase();
      if(mode === 'x' && currentUrl && !/\/i\/flow\/login|\/login\b/.test(currentUrl)) {
        const ses = existingWc.session;
        if(ses?.cookies?.get) {
          try {
            const cookies = await ses.cookies.get({domain: 'x.com'});
            if(Array.isArray(cookies)) {
              return cookies.some((c) => c.name === 'auth_token' || c.name === 'twid');
            }
          } catch(_error) {}
        }
        return true;
      }
      if(mode === 'reddit' && currentUrl && !/\/login\b|\/register\b/.test(currentUrl)) {
        const ses = existingWc.session;
        if(ses?.cookies?.get) {
          try {
            const cookies = await ses.cookies.get({domain: 'reddit.com'});
            if(Array.isArray(cookies)) {
              return cookies.some((c) => c.name === 'reddit_session' || c.name === 'token_v2');
            }
          } catch(_error) {}
        }
        return true;
      }
      if(mode === 'whatsapp' && currentUrl.includes('web.whatsapp.com')) {
        try {
          const loggedIn = await existingWc.executeJavaScript(
            'Boolean(document.querySelector("#pane-side, [data-testid=\\"chat-list\\"], [aria-label*=\\"Chat list\\" i]"))',
            true
          );
          if(loggedIn) {
            return true;
          }
        } catch(_error) {}
      }
    }

    const partition = getServicePartition(mode, resolvedAccountId);
    const ses = session?.fromPartition?.(partition);
    if(ses?.cookies?.get) {
      try {
        if(mode === 'x') {
          const cookies = await ses.cookies.get({domain: 'x.com'});
          if(Array.isArray(cookies) && cookies.some((c) => c.name === 'auth_token' || c.name === 'twid')) {
            return true;
          }
        } else if(mode === 'reddit') {
          const cookies = await ses.cookies.get({domain: 'reddit.com'});
          if(Array.isArray(cookies) && cookies.some((c) => c.name === 'reddit_session' || c.name === 'token_v2')) {
            return true;
          }
        } else if(mode === 'whatsapp') {
          const cookies = await ses.cookies.get({domain: 'whatsapp.com'});
          if(Array.isArray(cookies) && cookies.length > 0) {
            return true;
          }
          // WhatsApp Web stores credentials in IndexedDB/LocalStorage under Partitions/<partition>
          if(accountsStorePath) {
            const partitionDir = path.join(path.dirname(accountsStorePath), 'Partitions', partition.replace(/^persist:/, ''));
            const idbDir = path.join(partitionDir, 'IndexedDB');
            if(fs.existsSync(idbDir) && fs.readdirSync(idbDir).length > 0) {
              return true;
            }
          }
        }
      } catch(_error) {}
    }

    return false;
  }

  async function routeCrossLink(urlString, options = {}) {
    const resolved = resolveCrossWorkspaceLink(urlString);
    if(!resolved) {
      return false;
    }

    if(resolved.mode === 'telegram') {
      await focusWorkspace('telegram');
      const tgWc = getWebContents('telegram', {createIfMissing: true});
      if(isWebContentsUsable(tgWc)) {
        const serializedUrl = JSON.stringify(resolved.url);
        try {
          const opened = await tgWc.executeJavaScript(
            `(async () => {
              const im = window.appImManager;
              if(im && typeof im.openUrl === 'function') {
                await im.openUrl(${serializedUrl});
                return true;
              }
              return false;
            })()`,
            true
          );
          if(opened) {
            return true;
          }
        } catch(_error) {}
      }
      return true;
    }

    const loggedIn = options.force || !resolved.requiresLogin || await isServiceLoggedIn(resolved.mode);
    if(!loggedIn) {
      return false;
    }

    await focusWorkspace(resolved.mode);
    const wc = getWebContents(resolved.mode, {createIfMissing: true});
    if(isWebContentsUsable(wc) && typeof wc.loadURL === 'function') {
      await wc.loadURL(resolved.url);
      return true;
    }

    return false;
  }

  return {
    isServiceLoggedIn,
    routeCrossLink
  };
}

module.exports = {
  createCrossLinkRouter
};
