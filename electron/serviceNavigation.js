const {shell} = require('electron');
const {isAllowedServiceUrl, isWebContentsUsable, parseHttpUrl} = require('./multimodalConstants');

const X_HOST_RE = /^(?:(?:www|mobile)\.)?(?:x\.com|twitter\.com|fxtwitter\.com|vxtwitter\.com|fixupx\.com|fixvx\.com|xcancel\.com)$/i;
const REDDIT_HOST_RE = /^(?:(?:www|old|new|np|m)\.)?reddit\.com$/i;
const TELEGRAM_HOST_RE = /^(?:www\.)?(?:t\.me|telegram\.me|telegram\.dog)$/i;

function resolveCrossWorkspaceLink(urlString) {
  if(typeof urlString !== 'string' || !urlString.trim()) {
    return null;
  }

  let url;
  try {
    url = new URL(urlString.trim());
  } catch(_error) {
    return null;
  }

  if(url.protocol === 'tg:') {
    return {
      mode:          'telegram',
      url:           url.toString(),
      requiresLogin: false
    };
  }

  if(url.protocol !== 'https:' && url.protocol !== 'http:') {
    return null;
  }

  const host = url.hostname.toLowerCase();

  if(TELEGRAM_HOST_RE.test(host)) {
    return {
      mode:          'telegram',
      url:           url.toString(),
      requiresLogin: false
    };
  }

  if(X_HOST_RE.test(host)) {
    // Skip OAuth/auth endpoints so sign-in flows stay untouched
    if(/^\/i\/oauth|^\/oauth/i.test(url.pathname)) {
      return null;
    }
    const targetUrl = new URL(url.pathname + url.search + url.hash, 'https://x.com').toString();
    return {
      mode:          'x',
      url:           targetUrl,
      requiresLogin: true
    };
  }

  if(host === 'wa.me' || host === 'www.wa.me') {
    const phone = url.pathname.replace(/^\/+|\/+$/g, '').replace(/[^\d]/g, '');
    const text = url.searchParams.get('text') || '';
    const params = new URLSearchParams();
    if(phone) params.set('phone', phone);
    if(text) params.set('text', text);
    const query = params.toString();
    return {
      mode:          'whatsapp',
      url:           query ? `https://web.whatsapp.com/send?${query}` : 'https://web.whatsapp.com/',
      requiresLogin: true
    };
  }

  if(host === 'api.whatsapp.com' && /^\/send\/?$/i.test(url.pathname)) {
    return {
      mode:          'whatsapp',
      url:           `https://web.whatsapp.com/send${url.search}`,
      requiresLogin: true
    };
  }

  if(host === 'chat.whatsapp.com') {
    const code = url.pathname.replace(/^\/(?:invite\/)?|\/+$/g, '').split('/')[0];
    return {
      mode:          'whatsapp',
      url:           code ? `https://web.whatsapp.com/accept?code=${encodeURIComponent(code)}` : 'https://web.whatsapp.com/',
      requiresLogin: true
    };
  }

  if(host === 'web.whatsapp.com') {
    return {
      mode:          'whatsapp',
      url:           url.toString(),
      requiresLogin: true
    };
  }

  if(REDDIT_HOST_RE.test(host)) {
    const targetUrl = new URL(url.pathname + url.search + url.hash, 'https://www.reddit.com').toString();
    return {
      mode:          'reddit',
      url:           targetUrl,
      requiresLogin: true
    };
  }

  if(host === 'redd.it' || host === 'www.redd.it') {
    const postId = url.pathname.replace(/^\/+|\/+$/g, '').split('/')[0];
    return {
      mode:          'reddit',
      url:           postId ? `https://www.reddit.com/comments/${encodeURIComponent(postId)}/${url.search}${url.hash}` : 'https://www.reddit.com/',
      requiresLogin: true
    };
  }

  return null;
}

function canOpenExternally(url) {
  return ['https:', 'http:', 'mailto:', 'tg:'].includes(url.protocol);
}

function openExternal(urlString) {
  try {
    const url = new URL(urlString);

    if(canOpenExternally(url)) {
      shell.openExternal(url.toString());
    }
  } catch(error) {
    console.warn('Blocked invalid external URL:', urlString);
  }
}

function bindServiceNavigation({wc, mode, mainWindow, dialog, openExternal, routeCrossLink}) {
  async function offerDirectLogin() {
    const {response} = await dialog.showMessageBox(mainWindow, {
      type:      'info',
      message:   'Sign in directly to X',
      detail:    'Google sign-in is unavailable in this embedded browser. Enter your email, phone or username on X. ' +
        'If you usually use Google, choose “Forgot password?” on X to set a password.',
      buttons:   ['Open X sign-in', 'Cancel'],
      defaultId: 0,
      cancelId:  1
    });
    if(response === 0 && isWebContentsUsable(wc)) {
      await wc.loadURL('https://x.com/i/flow/login');
    }
  }

  function interceptGoogleLogin(url) {
    if(mode !== 'x') return false;
    const target = parseHttpUrl(url);
    if(target?.origin !== 'https://accounts.google.com' ||
      !/^\/(?:v\d+\/)?(?:gsi|o\/oauth2|signin)(?:\/|$)/.test(target.pathname)) {
      return false;
    }
    offerDirectLogin().catch(console.error);
    return true;
  }

  function handleNavigation(url) {
    if(interceptGoogleLogin(url)) return true;
    if(isAllowedServiceUrl(mode, url)) return false;
    if(typeof routeCrossLink === 'function' && resolveCrossWorkspaceLink(url)) {
      Promise.resolve(routeCrossLink(url, {sourceMode: mode})).then((handled) => {
        if(!handled) {
          openExternal?.(url);
        }
      }).catch(() => {
        openExternal?.(url);
      });
      return true;
    }
    openExternal?.(url);
    return true;
  }

  wc.on?.('will-redirect', (event) => {
    if(event.isMainFrame && interceptGoogleLogin(event.url)) {
      event.preventDefault();
    }
  });

  wc.setWindowOpenHandler?.(({url}) => {
    if(!handleNavigation(url)) {
      wc.loadURL(url).catch(console.error);
    }
    return {action: 'deny'};
  });

  wc.on?.('will-navigate', (event, url) => {
    if(handleNavigation(url)) {
      event.preventDefault();
    }
  });
}

module.exports = {bindServiceNavigation, openExternal, resolveCrossWorkspaceLink};
