export const PLATFORM_IDS = Object.freeze({
  ELECTRON: 'electron',
  ANDROID: 'android',
  IOS: 'ios',
  WEB: 'web'
});

export const PLATFORM_CAPABILITIES = Object.freeze([
  'externalLinks',
  'contentProtection',
  'customWindowControls',
  'multimodal',
  'bridge',
  'automation',
  'pip',
  'prefs',
  'downloads',
  'spellcheck',
  'proxy',
  'popout',
  'mediaTranscode',
  'locale',
  'haptics',
  'toast',
  'nativeShare',
  'clipboard'
]);

export const DEFAULT_CAPABILITIES = Object.freeze(
  PLATFORM_CAPABILITIES.reduce((acc, capability) => {
    acc[capability] = false;
    return acc;
  }, {})
);

export function isSafeHostObject(value) {
  if(!value || typeof value !== 'object') {
    return false;
  }
  if(typeof Node !== 'undefined' && value instanceof Node) {
    return false;
  }
  if(typeof HTMLCollection !== 'undefined' && value instanceof HTMLCollection) {
    return false;
  }
  if(typeof value.nodeType === 'number') {
    return false;
  }
  return true;
}

function asFunctionOrNull(fn) {
  return typeof fn === 'function' ? fn : null;
}

function asSubsystemOrNull(value) {
  return isSafeHostObject(value) ? value : null;
}

export function createPlatformHost(spec = {}) {
  const safeSpec = spec && typeof spec === 'object' ? spec : {};
  const rawShell = safeSpec.shell && typeof safeSpec.shell === 'object' ? safeSpec.shell : {};

  const shell = Object.freeze({
    openExternal: asFunctionOrNull(rawShell.openExternal),
    setContentProtection: asFunctionOrNull(rawShell.setContentProtection),
    share: asFunctionOrNull(rawShell.share),
    haptic: asFunctionOrNull(rawShell.haptic),
    toast: asFunctionOrNull(rawShell.toast),
    copyText: asFunctionOrNull(rawShell.copyText),
    readText: asFunctionOrNull(rawShell.readText),
    saveFile: asFunctionOrNull(rawShell.saveFile)
  });

  const windowSub = asSubsystemOrNull(safeSpec.window);
  const multimodal = asSubsystemOrNull(safeSpec.multimodal);
  const bridge = asSubsystemOrNull(safeSpec.bridge);
  const automation = asSubsystemOrNull(safeSpec.automation);
  const pip = asSubsystemOrNull(safeSpec.pip);
  const prefs = asSubsystemOrNull(safeSpec.prefs);
  const downloads = asSubsystemOrNull(safeSpec.downloads);
  const spellcheck = asSubsystemOrNull(safeSpec.spellcheck);
  const proxy = asSubsystemOrNull(safeSpec.proxy);
  const popout = asSubsystemOrNull(safeSpec.popout);
  const mediaTranscode = asSubsystemOrNull(safeSpec.mediaTranscode);
  const locale = asSubsystemOrNull(safeSpec.locale);

  const derivedCapabilities = {
    ...DEFAULT_CAPABILITIES,
    externalLinks: Boolean(shell.openExternal),
    contentProtection: Boolean(shell.setContentProtection),
    customWindowControls: Boolean(windowSub?.isCustomWindow),
    multimodal: Boolean(multimodal && typeof multimodal.getState === 'function' && typeof multimodal.switchMode === 'function'),
    bridge: Boolean(bridge && typeof bridge.share === 'function' && typeof bridge.getHistory === 'function'),
    automation: Boolean(
      automation && (
        typeof automation.getState === 'function' ||
        typeof automation.saveRule === 'function' ||
        typeof automation.reportEvent === 'function'
      )
    ),
    pip: Boolean(pip?.supported),
    prefs: Boolean(prefs && (typeof prefs.get === 'function' || typeof prefs.set === 'function')),
    downloads: Boolean(downloads),
    spellcheck: Boolean(spellcheck),
    proxy: Boolean(proxy),
    popout: Boolean(popout),
    mediaTranscode: Boolean(
      mediaTranscode &&
      typeof mediaTranscode.createSession === 'function' &&
      typeof mediaTranscode.closeSession === 'function'
    ),
    locale: Boolean(locale && typeof locale.getSystemFormatting === 'function'),
    haptics: Boolean(shell.haptic),
    toast: Boolean(shell.toast),
    nativeShare: Boolean(shell.share),
    clipboard: Boolean(shell.copyText || shell.readText)
  };

  if(safeSpec.capabilities && typeof safeSpec.capabilities === 'object') {
    for(const capability of PLATFORM_CAPABILITIES) {
      if(typeof safeSpec.capabilities[capability] === 'boolean') {
        derivedCapabilities[capability] = safeSpec.capabilities[capability];
      }
    }
  }

  const host = {
    id: typeof safeSpec.id === 'string' && safeSpec.id ? safeSpec.id : PLATFORM_IDS.WEB,
    os: typeof safeSpec.os === 'string' && safeSpec.os ? safeSpec.os : 'web',
    isNative: Boolean(safeSpec.isNative),
    isDesktop: Boolean(safeSpec.isDesktop),
    isMobile: Boolean(safeSpec.isMobile),
    capabilities: Object.freeze(derivedCapabilities),
    shell,
    window: windowSub,
    multimodal,
    bridge,
    automation,
    pip,
    prefs,
    downloads,
    spellcheck,
    proxy,
    popout,
    mediaTranscode,
    locale
  };

  if(safeSpec.raw !== undefined) {
    Object.defineProperty(host, 'raw', {
      value: safeSpec.raw,
      enumerable: false,
      configurable: false,
      writable: false
    });
  }

  return Object.freeze(host);
}
