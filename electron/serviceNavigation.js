const {shell} = require('electron');
const {isAllowedServiceUrl, isWebContentsUsable, parseHttpUrl} = require('./multimodalConstants');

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

function bindServiceNavigation({wc, mode, mainWindow, dialog, openExternal}) {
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

module.exports = {bindServiceNavigation, openExternal};
