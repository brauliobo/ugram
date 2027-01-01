import {PLATFORM_IDS, createPlatformHost} from '../contract';

function hapticDurationForStyle(style) {
  switch(String(style || '').toLowerCase()) {
    case 'heavy':
      return 40;
    case 'medium':
      return 20;
    default:
      return 10;
  }
}

export function saveFileInBrowser(options = {}, win = typeof window !== 'undefined' ? window : undefined) {
  const doc = win?.document || (typeof document !== 'undefined' ? document : null);
  const urlApi = win?.URL || (typeof URL !== 'undefined' ? URL : null);
  const {
    blob,
    content,
    url,
    fileName = 'download',
    mimeType = '',
    objectUrlScope,
    onComplete,
    revokeDelayMs
  } = options || {};

  let resolvedUrl = typeof url === 'string' && url ? url : '';
  let ownsObjectUrl = false;
  if(!resolvedUrl && (blob !== undefined || content !== undefined)) {
    const resolvedBlob = blob instanceof Blob
      ? blob
      : new Blob([content], {type: mimeType || 'application/octet-stream'});
    if(objectUrlScope && typeof objectUrlScope.create === 'function') {
      resolvedUrl = objectUrlScope.create(resolvedBlob);
      ownsObjectUrl = true;
    } else if(typeof urlApi?.createObjectURL === 'function') {
      resolvedUrl = urlApi.createObjectURL(resolvedBlob);
      ownsObjectUrl = true;
    }
  }

  if(!resolvedUrl || !doc || typeof doc.createElement !== 'function') {
    onComplete?.();
    return Promise.resolve({ok: false, fileName, url: resolvedUrl || ''});
  }

  const anchor = doc.createElement('a');
  anchor.href = resolvedUrl;
  anchor.download = fileName;
  anchor.target = '_blank';
  anchor.rel = 'noopener';
  if(anchor.style) {
    anchor.style.position = 'absolute';
    anchor.style.top = '1px';
    anchor.style.left = '1px';
  }
  doc.body?.append?.(anchor);

  try {
    const MouseEventCtor = win?.MouseEvent || (typeof MouseEvent === 'function' ? MouseEvent : null);
    if(MouseEventCtor) {
      anchor.dispatchEvent(new MouseEventCtor('click', {bubbles: true, cancelable: false}));
    } else {
      anchor.click();
    }
  } catch(e) {
    console.error('Download click error', e);
    try {
      anchor.click();
    } catch(_err) {
      win?.open?.(resolvedUrl, '_blank', 'noopener,noreferrer');
    }
  }

  const delay = typeof revokeDelayMs === 'number'
    ? revokeDelayMs
    : (objectUrlScope ? 1000 : 100);
  const cleanup = () => {
    anchor.remove?.();
    if(ownsObjectUrl) {
      if(objectUrlScope && typeof objectUrlScope.release === 'function') {
        objectUrlScope.release(resolvedUrl);
      } else {
        urlApi?.revokeObjectURL?.(resolvedUrl);
      }
    }
    onComplete?.();
  };

  if(typeof setTimeout === 'function') {
    setTimeout(cleanup, delay);
  } else {
    cleanup();
  }

  return Promise.resolve({ok: true, url: resolvedUrl, fileName});
}

export function createWebAdapter(win = typeof window !== 'undefined' ? window : undefined) {
  const doc = win?.document || (typeof document !== 'undefined' ? document : null);
  const nav = win?.navigator || (typeof navigator !== 'undefined' ? navigator : null);

  const shell = {
    openExternal: typeof win?.open === 'function'
      ? (url) => win.open(url, '_blank', 'noopener,noreferrer')
      : null,
    setContentProtection: null,
    share: typeof nav?.share === 'function'
      ? (payload) => nav.share(payload)
      : null,
    haptic: typeof nav?.vibrate === 'function'
      ? (style = 'light') => nav.vibrate(hapticDurationForStyle(style))
      : null,
    toast: null,
    copyText: typeof nav?.clipboard?.writeText === 'function'
      ? (text) => nav.clipboard.writeText(String(text || ''))
      : null,
    readText: typeof nav?.clipboard?.readText === 'function'
      ? () => nav.clipboard.readText()
      : null,
    saveFile: (options) => saveFileInBrowser(options, win)
  };

  const pip = Object.freeze({
    supported: Boolean(doc?.pictureInPictureEnabled),
    focusMainWindow: () => win?.focus?.(),
    enterNativePip: null,
    setVideoPlaying: null
  });

  const locale = Object.freeze({
    getSystemFormatting: () => {
      try {
        const resolved = new Intl.DateTimeFormat(undefined, {
          hour: 'numeric',
          minute: '2-digit'
        }).resolvedOptions();
        const hourCycle = resolved.hourCycle === 'h11' || resolved.hourCycle === 'h12' || resolved.hour12 === true
          ? 'h12'
          : 'h23';
        return {
          locale: resolved.locale || nav?.language || null,
          hourCycle,
          platform: 'web',
          source: 'intl:web'
        };
      } catch(_err) {
        return {
          locale: nav?.language || null,
          hourCycle: null,
          platform: 'web',
          source: 'navigator:fallback'
        };
      }
    }
  });

  return createPlatformHost({
    id: PLATFORM_IDS.WEB,
    os: 'web',
    isNative: false,
    isDesktop: false,
    isMobile: false,
    shell,
    pip,
    locale
  });
}
