export const BRIDGE_CHANNEL_NAME = 'ugram-multimodal-bridge';
export const MAX_BRIDGE_HISTORY = 100;
export const DEFAULT_DRAWER_WIDTH = 400;

export const MULTIMODAL_MODES = Object.freeze([
  Object.freeze({
    id: 'telegram',
    label: 'Telegram',
    url: 'https://web.telegram.org/k/',
    shortcut: 'Ctrl+1'
  }),
  Object.freeze({
    id: 'x',
    label: 'X',
    url: 'https://x.com/home',
    shortcut: 'Ctrl+2'
  }),
  Object.freeze({
    id: 'whatsapp',
    label: 'WhatsApp',
    url: 'https://web.whatsapp.com/',
    shortcut: 'Ctrl+3'
  }),
  Object.freeze({
    id: 'reddit',
    label: 'Reddit',
    url: 'https://www.reddit.com/',
    shortcut: 'Ctrl+4'
  })
]);

export const MULTIMODAL_MODE_IDS = Object.freeze(MULTIMODAL_MODES.map((m) => m.id));

export const MODE_MAP = Object.freeze(
  MULTIMODAL_MODES.reduce((acc, mode) => {
    acc[mode.id] = mode;
    return acc;
  }, {})
);

export function isValidMode(mode) {
  return typeof mode === 'string' && Object.prototype.hasOwnProperty.call(MODE_MAP, mode);
}

export function getModeMeta(mode) {
  return MODE_MAP[mode] || MODE_MAP.telegram;
}

export function getSafeElectronHelpers() {
  const helpers = typeof window !== 'undefined' ? window.electronHelpers : undefined;
  if(
    !helpers ||
    typeof helpers !== 'object' ||
    (typeof Node !== 'undefined' && helpers instanceof Node) ||
    (typeof HTMLCollection !== 'undefined' && helpers instanceof HTMLCollection)
  ) {
    return null;
  }
  return helpers;
}

export function getElectronMultimodalApi() {
  const mm = getSafeElectronHelpers()?.multimodal;
  if(mm && typeof mm.switchMode === 'function' && typeof mm.getState === 'function') {
    return mm;
  }
  return null;
}

export function getElectronBridgeApi() {
  const bridge = getSafeElectronHelpers()?.bridge;
  if(bridge && typeof bridge.share === 'function' && typeof bridge.getHistory === 'function') {
    return bridge;
  }
  return null;
}

export function getElectronAutomationApi() {
  const automation = getSafeElectronHelpers()?.automation;
  if(automation && typeof automation.getState === 'function' && typeof automation.saveRule === 'function') {
    return automation;
  }
  return null;
}

export function getElectronWindowControls() {
  const controls = getSafeElectronHelpers()?.windowControls;
  return controls && typeof controls === 'object' ? controls : null;
}

export function isElectronEnvironment() {
  const helpers = getSafeElectronHelpers();
  return Boolean(getElectronMultimodalApi() || typeof helpers?.openExternal === 'function');
}

export function clampBounds(rect) {
  return {
    x: Math.max(0, Math.round(Number(rect.x) || 0)),
    y: Math.max(0, Math.round(Number(rect.y) || 0)),
    width: Math.max(0, Math.round(Number(rect.width) || 0)),
    height: Math.max(0, Math.round(Number(rect.height) || 0))
  };
}

export function inferShareKind({kind, text, url, files} = {}) {
  if(typeof kind === 'string' && kind.trim()) {
    return kind.trim();
  }
  if(Array.isArray(files) && files.length) {
    return 'media';
  }
  return url && !text ? 'link' : 'text';
}

export function composeShareText(text, url) {
  const cleanText = typeof text === 'string' ? text.trim() : '';
  const cleanUrl = typeof url === 'string' ? url.trim() : '';
  if(cleanText && cleanUrl) {
    if(cleanText.includes(cleanUrl)) {
      return cleanText;
    }
    return `${cleanText}\n${cleanUrl}`;
  }
  return cleanText || cleanUrl || '';
}

export function buildShareIntentUrl(target, payload) {
  const cleanText = typeof payload?.text === 'string' ? payload.text.trim() : '';
  const cleanUrl = typeof payload?.url === 'string' ? payload.url.trim() : '';
  const composed = composeShareText(cleanText, cleanUrl);
  if(target === 'x') {
    const params = new URLSearchParams();
    if(cleanText) {
      params.set('text', cleanText);
    }
    if(cleanUrl && !cleanText.includes(cleanUrl)) {
      params.set('url', cleanUrl);
    }
    const qs = params.toString();
    return qs ? `https://x.com/intent/post?${qs}` : 'https://x.com/intent/post';
  }
  if(target === 'whatsapp') {
    const params = new URLSearchParams();
    if(composed) {
      params.set('text', composed);
    }
    const qs = params.toString();
    return qs ? `https://wa.me/?${qs}` : 'https://web.whatsapp.com/';
  }
  if(target === 'reddit') {
    const cleanTitle = typeof payload?.title === 'string' ? payload.title.trim() : '';
    const params = new URLSearchParams();
    if(cleanUrl) {
      params.set('url', cleanUrl);
      const titleVal = cleanTitle || cleanText;
      if(titleVal) {
        params.set('title', titleVal);
      }
    } else {
      if(cleanTitle) {
        params.set('title', cleanTitle);
      }
      if(cleanText) {
        params.set('text', cleanText);
      }
    }
    const qs = params.toString();
    return qs ? `https://www.reddit.com/submit?${qs}` : 'https://www.reddit.com/submit';
  }
  return null;
}

export function normalizeSharePayload(payload = {}, fallbackSource = 'telegram') {
  const files = Array.isArray(payload.files) ? payload.files
    .filter((f) => f && (typeof f.dataUrl === 'string' || f instanceof File || f instanceof Blob))
    .map((f, index) => ({
      name: typeof f.name === 'string' && f.name.trim() ? f.name.trim() : `attachment-${index + 1}`,
      mime: typeof f.mime === 'string' && f.mime.trim() ? f.mime.trim() : (typeof f.type === 'string' && f.type ? f.type : 'application/octet-stream'),
      dataUrl: typeof f.dataUrl === 'string' ? f.dataUrl : '',
      size: typeof f.size === 'number' ? f.size : 0
    })) : [];

  const text = typeof payload.text === 'string' ? payload.text.trim() : '';
  const url = typeof payload.url === 'string' ? payload.url.trim() : '';
  const title = typeof payload.title === 'string' ? payload.title.trim() : '';
  const author = typeof payload.author === 'string' ? payload.author.trim() : '';
  const source = isValidMode(payload.source) ? payload.source : (fallbackSource || 'telegram');
  const target = isValidMode(payload.target) ? payload.target : 'telegram';
  const kind = inferShareKind({kind: payload.kind, text, url, files});

  const id = typeof payload.id === 'string' && payload.id.trim() ?
    payload.id.trim() :
    `share_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  return {
    id,
    source,
    target,
    kind,
    text,
    url,
    title,
    author,
    files,
    switchTab: payload.switchTab !== undefined ? Boolean(payload.switchTab) : false,
    createdAt: typeof payload.createdAt === 'number' ? payload.createdAt : Date.now(),
    meta: payload.meta && typeof payload.meta === 'object' ? {...payload.meta} : undefined
  };
}
