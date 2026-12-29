import {PLATFORM_IDS, createPlatformHost, isSafeHostObject} from '../contract';
import {saveFileInBrowser} from './webAdapter';

const iosRuntimeStates = new WeakMap();

function getDirectIosBridge(win) {
  if(!win || typeof win !== 'object') {
    return null;
  }
  const direct = win.__ugramIosBridge;
  if(!isSafeHostObject(direct)) {
    return null;
  }
  if(
    typeof direct.openExternal === 'function' ||
    typeof direct.invoke === 'function' ||
    typeof direct.postMessage === 'function'
  ) {
    return direct;
  }
  return null;
}

function getWkMessageHandler(win) {
  if(!win || typeof win !== 'object') {
    return null;
  }
  const handler = win.webkit?.messageHandlers?.ugramBridge;
  if(isSafeHostObject(handler) && typeof handler.postMessage === 'function') {
    return handler;
  }
  return null;
}

function ensureIosRuntime(win) {
  let state = iosRuntimeStates.get(win);
  if(!state) {
    state = {
      seq: 0,
      pending: new Map(),
      listeners: new Map()
    };
    iosRuntimeStates.set(win, state);
  }

  if(typeof win.__ugramIosResolve !== 'function') {
    win.__ugramIosResolve = (idOrEnvelope, result, error) => {
      const isEnvelope = idOrEnvelope && typeof idOrEnvelope === 'object';
      const id = isEnvelope ? idOrEnvelope.id : idOrEnvelope;
      const entry = state.pending.get(id);
      if(!entry) {
        return false;
      }
      state.pending.delete(id);
      const err = isEnvelope
        ? (idOrEnvelope.ok === false ? (idOrEnvelope.error || 'IOS_BRIDGE_ERROR') : idOrEnvelope.error)
        : error;
      if(err) {
        entry.reject(err instanceof Error ? err : new Error(String(err)));
      } else {
        entry.resolve(isEnvelope ? idOrEnvelope.result : result);
      }
      return true;
    };
  }

  if(typeof win.__ugramIosDispatch !== 'function') {
    win.__ugramIosDispatch = (eventName, payload) => {
      const set = state.listeners.get(String(eventName || ''));
      if(!set || set.size === 0) {
        return 0;
      }
      let count = 0;
      for(const fn of [...set]) {
        try {
          fn(payload);
          count++;
        } catch(_err) {}
      }
      return count;
    };
  }

  return state;
}

export function isIosHost(win = typeof window !== 'undefined' ? window : undefined) {
  return Boolean(getDirectIosBridge(win) || getWkMessageHandler(win));
}

export function createIosAdapter(win = typeof window !== 'undefined' ? window : undefined) {
  const direct = getDirectIosBridge(win);
  const wkHandler = getWkMessageHandler(win);
  if(!direct && !wkHandler) {
    return null;
  }

  const runtime = ensureIosRuntime(win);

  function invokeNative(action, payload) {
    if(direct && typeof direct.invoke === 'function') {
      return Promise.resolve(direct.invoke(action, payload));
    }
    if(wkHandler) {
      const id = `ios_${++runtime.seq}`;
      return new Promise((resolve, reject) => {
        runtime.pending.set(id, {resolve, reject});
        try {
          wkHandler.postMessage({id, action, payload});
        } catch(error) {
          runtime.pending.delete(id);
          reject(error);
        }
      });
    }
    if(direct && typeof direct.postMessage === 'function') {
      const id = `ios_${++runtime.seq}`;
      return new Promise((resolve, reject) => {
        runtime.pending.set(id, {resolve, reject});
        try {
          direct.postMessage({id, action, payload});
        } catch(error) {
          runtime.pending.delete(id);
          reject(error);
        }
      });
    }
    return Promise.resolve(undefined);
  }

  function subscribeEvent(eventName, listener) {
    if(typeof listener !== 'function') {
      return () => {};
    }
    const key = String(eventName || '');
    if(!runtime.listeners.has(key)) {
      runtime.listeners.set(key, new Set());
    }
    runtime.listeners.get(key).add(listener);
    return () => {
      const set = runtime.listeners.get(key);
      if(set) {
        set.delete(listener);
        if(set.size === 0) {
          runtime.listeners.delete(key);
        }
      }
    };
  }

  const hasAsyncTransport = Boolean(wkHandler || typeof direct?.invoke === 'function' || typeof direct?.postMessage === 'function');

  const shell = {
    openExternal: typeof direct?.openExternal === 'function'
      ? (url) => direct.openExternal(String(url || ''))
      : (hasAsyncTransport ? (url) => invokeNative('shell.openExternal', {url: String(url || '')}) : null),
    setContentProtection: typeof direct?.setContentProtection === 'function'
      ? (enabled) => direct.setContentProtection(Boolean(enabled))
      : (hasAsyncTransport ? (enabled) => invokeNative('shell.setContentProtection', {enabled: Boolean(enabled)}) : null),
    share: typeof direct?.share === 'function'
      ? (payload = {}) => direct.share(payload)
      : (hasAsyncTransport ? (payload = {}) => invokeNative('shell.share', payload) : null),
    haptic: typeof direct?.haptic === 'function'
      ? (style = 'light') => direct.haptic(String(style))
      : (hasAsyncTransport ? (style = 'light') => invokeNative('shell.haptic', {style: String(style)}) : null),
    toast: typeof direct?.toast === 'function'
      ? (message) => direct.toast(String(message || ''))
      : (hasAsyncTransport ? (message) => invokeNative('shell.toast', {message: String(message || '')}) : null),
    copyText: typeof direct?.copyText === 'function'
      ? (text) => direct.copyText(String(text || ''))
      : (hasAsyncTransport ? (text) => invokeNative('shell.copyText', {text: String(text || '')}) : null),
    readText: typeof direct?.readText === 'function'
      ? () => direct.readText()
      : (hasAsyncTransport ? () => invokeNative('shell.readText') : null),
    saveFile: typeof direct?.saveFile === 'function'
      ? (options) => direct.saveFile(options)
      : (options) => saveFileInBrowser(options, win)
  };

  const directBridge = isSafeHostObject(direct?.bridge) ? direct.bridge : null;
  const bridge = directBridge
    ? directBridge
    : (hasAsyncTransport ? Object.freeze({
      share: (payload) => invokeNative('bridge.share', payload),
      getHistory: (options) => invokeNative('bridge.getHistory', options),
      clearHistory: () => invokeNative('bridge.clearHistory'),
      deliver: (payloadOrId, target, opts) => invokeNative('bridge.deliver', {payloadOrId, target, opts}),
      onIncoming: (listener) => subscribeEvent('bridge:incoming', listener),
      onUpdate: (listener) => subscribeEvent('bridge:update', listener)
    }) : null);

  const directPip = isSafeHostObject(direct?.pip) ? direct.pip : null;
  const pip = directPip || hasAsyncTransport
    ? Object.freeze({
      supported: Boolean(directPip ? directPip.supported : true),
      focusMainWindow: () => {},
      enterNativePip: typeof directPip?.enterNativePip === 'function'
        ? () => directPip.enterNativePip()
        : () => invokeNative('pip.enter'),
      setVideoPlaying: typeof directPip?.setVideoPlaying === 'function'
        ? (playing) => directPip.setVideoPlaying(Boolean(playing))
        : (playing) => invokeNative('pip.setVideoPlaying', {playing: Boolean(playing)})
    })
    : null;

  const prefs = isSafeHostObject(direct?.prefs) && (typeof direct.prefs.get === 'function' || typeof direct.prefs.set === 'function')
    ? direct.prefs
    : null;
  const downloads = isSafeHostObject(direct?.downloads) ? direct.downloads : null;
  const popout = isSafeHostObject(direct?.popout) ? direct.popout : null;

  const locale = Object.freeze({
    getSystemFormatting: () => {
      const rawFormatting = typeof direct?.getSystemLocaleFormatting === 'function'
        ? direct.getSystemLocaleFormatting()
        : null;
      if(rawFormatting && typeof rawFormatting === 'object') {
        return {
          locale: typeof rawFormatting.locale === 'string' && rawFormatting.locale ? rawFormatting.locale : null,
          hourCycle: rawFormatting.hourCycle === 'h12' || rawFormatting.hourCycle === 'h23' ? rawFormatting.hourCycle : null,
          platform: 'ios',
          source: 'ios:bridge'
        };
      }
      return {locale: null, hourCycle: null, platform: 'ios', source: 'intl:ios'};
    }
  });

  return createPlatformHost({
    id: PLATFORM_IDS.IOS,
    os: 'ios',
    isNative: true,
    isDesktop: false,
    isMobile: true,
    shell,
    bridge,
    pip,
    prefs,
    downloads,
    popout,
    locale,
    raw: direct || wkHandler
  });
}
