const path = require('node:path');

const MULTIMODAL_MODES = ['telegram', 'x', 'whatsapp', 'reddit'];
const SHELL_TARGET = 'shell';
const DEFAULT_SHELL_BAR_HEIGHT = 38;
const DEFAULT_DRAWER_WIDTH = 400;
const ACCOUNT_POPOVER_WIDTH = 304;
const ACCOUNT_POPOVER_MIN_HEIGHT = 120;
const ACCOUNT_POPOVER_MAX_HEIGHT = 440;
const SHARE_TARGETS = [...MULTIMODAL_MODES, 'bridge'];
const VALID_SHARE_TARGETS = new Set(SHARE_TARGETS);
const DEFAULT_ACCOUNT_ID = 'default';
const DEFAULT_ACCOUNT_LABEL = 'Account 1';
const DEFAULT_TELEGRAM_ACCOUNT_NUMBER = 1;
const MIN_TELEGRAM_ACCOUNT_NUMBER = 1;
const MAX_TELEGRAM_ACCOUNT_NUMBER = 4;
const MAX_ACCOUNT_LABEL_LENGTH = 40;

const EXTERNAL_SERVICE_CONFIG = {
  x: {
    mode:         'x',
    title:        'X',
    url:          'https://x.com/home',
    partition:    'persist:ugram-x',
    allowedHosts: ['x.com', 'twitter.com', 'accounts.google.com', 'appleid.apple.com']
  },
  whatsapp: {
    mode:         'whatsapp',
    title:        'WhatsApp',
    url:          'https://web.whatsapp.com/',
    partition:    'persist:ugram-whatsapp',
    allowedHosts: ['web.whatsapp.com', 'whatsapp.com']
  },
  reddit: {
    mode:         'reddit',
    title:        'Reddit',
    url:          'https://www.reddit.com/',
    partition:    'persist:ugram-reddit',
    allowedHosts: [
      'reddit.com',
      'www.reddit.com',
      'old.reddit.com',
      'sh.reddit.com',
      'redd.it',
      'i.redd.it',
      'v.redd.it',
      'accounts.google.com',
      'appleid.apple.com'
    ]
  }
};

const MULTIMODAL_CHANNELS = {
  getState:          'ugram-multimodal-get-state',
  switchMode:        'ugram-multimodal-switch-mode',
  focusWorkspace:    'ugram-multimodal-focus-workspace',
  setBounds:         'ugram-multimodal-set-bounds',
  setOverlayVisible: 'ugram-multimodal-set-overlay-visible',
  setDrawerInset:    'ugram-multimodal-set-drawer-inset',
  setAccountPopover: 'ugram-multimodal-set-account-popover',
  navigate:          'ugram-multimodal-navigate',
  reload:            'ugram-multimodal-reload',
  goBack:            'ugram-multimodal-go-back',
  goForward:         'ugram-multimodal-go-forward',
  openExternalView:  'ugram-multimodal-open-external-view',
  addAccount:            'ugram-multimodal-add-account',
  switchAccount:         'ugram-multimodal-switch-account',
  switchTelegramAccount: 'ugram-multimodal-switch-telegram-account',
  warmTelegramAccounts:  'ugram-multimodal-warm-telegram-accounts',
  renameAccount:         'ugram-multimodal-rename-account',
  removeAccount:         'ugram-multimodal-remove-account',
  stateChanged:          'ugram-multimodal-state-changed'
};

const SERVICE_INTERNAL_CHANNELS = {
  badge:              'ugram-service-badge',
  share:              'ugram-service-share',
  receiveShare:       'ugram-service-receive-share',
  receiveShareResult: 'ugram-service-receive-share-result',
  automationEvent:    'ugram-service-automation-event',
  notificationClick:  'ugram-service-notification-click'
};

const AUTOMATION_CHANNELS = {
  getState:          'ugram-automation-get-state',
  saveRule:          'ugram-automation-save-rule',
  deleteRule:        'ugram-automation-delete-rule',
  toggleRule:        'ugram-automation-toggle-rule',
  setMasterEnabled:  'ugram-automation-set-master-enabled',
  testRule:          'ugram-automation-test-rule',
  clearRuns:         'ugram-automation-clear-runs',
  deleteRun:         'ugram-automation-delete-run',
  pruneRuns:         'ugram-automation-prune-runs',
  clearSeen:         'ugram-automation-clear-seen',
  cancelPendingJob:  'ugram-automation-cancel-pending-job',
  openChat:          'ugram-automation-open-chat',
  listTelegramPeers: 'ugram-automation-list-telegram-peers',
  triggerManual:     'ugram-automation-trigger-manual',
  telegramIncoming:  'ugram-automation-telegram-incoming',
  telegramRequest:   'ugram-automation-telegram-request',
  telegramResponse:  'ugram-automation-telegram-response',
  stateChanged:      'ugram-automation-state-changed'
};

const BRIDGE_CHANNELS = {
  share:        'ugram-bridge-share',
  getHistory:   'ugram-bridge-get-history',
  clearHistory: 'ugram-bridge-clear-history',
  deliver:      'ugram-bridge-deliver',
  incoming:     'ugram-bridge-incoming',
  updated:      'ugram-bridge-updated'
};

function isValidMode(mode) {
  return MULTIMODAL_MODES.includes(mode);
}

function isShellTarget(target) {
  return target === SHELL_TARGET;
}

function isValidControlTarget(target) {
  return isValidMode(target) || isShellTarget(target);
}

function isExternalMode(mode) {
  return Object.prototype.hasOwnProperty.call(EXTERNAL_SERVICE_CONFIG, mode);
}

function getServicePartition(mode, accountId = DEFAULT_ACCOUNT_ID) {
  const config = EXTERNAL_SERVICE_CONFIG[mode];
  if(!config) {
    throw new Error(`Unsupported external view mode: ${mode}`);
  }

  const normalizedId = typeof accountId === 'string' && accountId.trim()
    ? accountId.trim()
    : DEFAULT_ACCOUNT_ID;

  if(normalizedId === DEFAULT_ACCOUNT_ID) {
    return config.partition;
  }

  return `persist:ugram-${mode}-${normalizedId}`;
}

function makeViewKey(mode, accountId = DEFAULT_ACCOUNT_ID) {
  const normalizedId = typeof accountId === 'string' && accountId.trim()
    ? accountId.trim()
    : DEFAULT_ACCOUNT_ID;
  return `${mode}:${normalizedId}`;
}

function normalizeTelegramAccountNumber(value) {
  if(typeof value === 'number') {
    if(Number.isInteger(value) && value >= MIN_TELEGRAM_ACCOUNT_NUMBER && value <= MAX_TELEGRAM_ACCOUNT_NUMBER) {
      return value;
    }
    throw new Error(`Invalid Telegram account number: ${String(value)}`);
  }

  if(typeof value === 'string') {
    const trimmed = value.trim().toLowerCase();
    if(trimmed === DEFAULT_ACCOUNT_ID) {
      return DEFAULT_TELEGRAM_ACCOUNT_NUMBER;
    }
    const stripped = trimmed.startsWith('tg-') ? trimmed.slice(3) : trimmed;
    if(/^\d+$/.test(stripped)) {
      const parsed = Number.parseInt(stripped, 10);
      if(parsed >= MIN_TELEGRAM_ACCOUNT_NUMBER && parsed <= MAX_TELEGRAM_ACCOUNT_NUMBER) {
        return parsed;
      }
    }
  }

  throw new Error(`Invalid Telegram account number: ${String(value)}`);
}

function buildTelegramAccountUrl(baseUrl, accountNumber = DEFAULT_TELEGRAM_ACCOUNT_NUMBER, options = {}) {
  const slot = normalizeTelegramAccountNumber(accountNumber);
  if(typeof baseUrl !== 'string' || !baseUrl.trim()) {
    return '';
  }

  const trimmedBase = baseUrl.trim();
  const parsed = new URL(trimmedBase);
  const hasExplicitHash = Boolean(options?.preserveHash && typeof options?.hash === 'string' && options.hash);

  if(slot === DEFAULT_TELEGRAM_ACCOUNT_NUMBER && !hasExplicitHash && !parsed.searchParams.has('account')) {
    return trimmedBase;
  }

  if(slot === DEFAULT_TELEGRAM_ACCOUNT_NUMBER) {
    parsed.searchParams.delete('account');
  } else {
    parsed.searchParams.set('account', String(slot));
  }

  if(hasExplicitHash) {
    parsed.hash = options.hash.startsWith('#') ? options.hash : `#${options.hash}`;
  }

  return parsed.toString();
}

function normalizeTargetMode(target = 'telegram') {
  const value = target || 'telegram';
  return value === 'main' ? 'telegram' : value;
}

function isWindowUsable(win) {
  return Boolean(win && !win.isDestroyed?.());
}

function isWebContentsUsable(wc) {
  return Boolean(wc && !wc.isDestroyed?.());
}

function getUsableWebContents(view) {
  return isWebContentsUsable(view?.webContents) ? view.webContents : null;
}

function createBaseWebPreferences(isDev, extra = {}) {
  return {
    ...extra,
    contextIsolation:            true,
    sandbox:                     true,
    nodeIntegration:             false,
    webSecurity:                 true,
    allowRunningInsecureContent: false,
    backgroundThrottling:        false,
    devTools:                    !!isDev
  };
}

function parseHttpUrl(urlString) {
  if(typeof urlString !== 'string' || !urlString.trim()) {
    return null;
  }

  try {
    const parsed = new URL(urlString);
    if(parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed;
  } catch(error) {
    return null;
  }
}

function isAllowedServiceUrl(mode, urlString) {
  const config = EXTERNAL_SERVICE_CONFIG[mode];
  if(!config) {
    return false;
  }

  const parsed = parseHttpUrl(urlString);
  if(!parsed) {
    return false;
  }

  const hostname = parsed.hostname.toLowerCase();
  return config.allowedHosts.some((host) => hostname === host || hostname.endsWith(`.${host}`));
}

function isPathInside(candidatePath, baseDir) {
  const relative = path.relative(baseDir, candidatePath);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

function clampBounds(rect) {
  if(!rect || typeof rect !== 'object') {
    return {x: 0, y: 0, width: 0, height: 0};
  }

  const toNonNegativeInt = (value) => {
    const numeric = Number(value);
    if(!Number.isFinite(numeric)) {
      return 0;
    }
    return Math.max(0, Math.round(numeric));
  };

  return {
    x:      toNonNegativeInt(rect.x),
    y:      toNonNegativeInt(rect.y),
    width:  toNonNegativeInt(rect.width),
    height: toNonNegativeInt(rect.height)
  };
}

function formatShareText(item) {
  const parts = [];
  if(item?.text) {
    parts.push(item.text);
  }
  if(item?.url && !String(item.text || '').includes(item.url)) {
    parts.push(item.url);
  }
  return parts.join('\n') || item?.title || '';
}

module.exports = {
  ACCOUNT_POPOVER_MAX_HEIGHT,
  ACCOUNT_POPOVER_MIN_HEIGHT,
  ACCOUNT_POPOVER_WIDTH,
  AUTOMATION_CHANNELS,
  BRIDGE_CHANNELS,
  buildTelegramAccountUrl,
  clampBounds,
  createBaseWebPreferences,
  DEFAULT_ACCOUNT_ID,
  DEFAULT_ACCOUNT_LABEL,
  DEFAULT_DRAWER_WIDTH,
  DEFAULT_SHELL_BAR_HEIGHT,
  DEFAULT_TELEGRAM_ACCOUNT_NUMBER,
  EXTERNAL_SERVICE_CONFIG,
  formatShareText,
  getServicePartition,
  getUsableWebContents,
  isAllowedServiceUrl,
  isExternalMode,
  isPathInside,
  isShellTarget,
  isValidControlTarget,
  isValidMode,
  isWebContentsUsable,
  isWindowUsable,
  makeViewKey,
  MAX_ACCOUNT_LABEL_LENGTH,
  MAX_TELEGRAM_ACCOUNT_NUMBER,
  MIN_TELEGRAM_ACCOUNT_NUMBER,
  MULTIMODAL_CHANNELS,
  MULTIMODAL_MODES,
  normalizeTargetMode,
  normalizeTelegramAccountNumber,
  parseHttpUrl,
  SERVICE_INTERNAL_CHANNELS,
  SHARE_TARGETS,
  SHELL_TARGET,
  VALID_SHARE_TARGETS
};
