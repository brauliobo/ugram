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
      : null
  };

  const pip = Object.freeze({
    supported: Boolean(doc?.pictureInPictureEnabled),
    focusMainWindow: () => win?.focus?.(),
    enterNativePip: null,
    setVideoPlaying: null
  });

  return createPlatformHost({
    id: PLATFORM_IDS.WEB,
    os: 'web',
    isNative: false,
    isDesktop: false,
    isMobile: false,
    shell,
    pip
  });
}
