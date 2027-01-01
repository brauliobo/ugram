import {
  DEFAULT_CAPABILITIES,
  PLATFORM_CAPABILITIES,
  PLATFORM_IDS,
  createPlatformHost,
  isSafeHostObject
} from './contract';
import {createAndroidAdapter, isAndroidHost} from './adapters/androidAdapter';
import {createElectronAdapter, isElectronHost} from './adapters/electronAdapter';
import {createIosAdapter, isIosHost} from './adapters/iosAdapter';
import {createWebAdapter} from './adapters/webAdapter';
import {requestPersistentStorage} from './persistStorage';

let registeredAdapter = null;

function resolveDefaultWindow(win) {
  return win !== undefined ? win : (typeof window !== 'undefined' ? window : undefined);
}

export function registerPlatformAdapter(adapterOrFactory) {
  registeredAdapter = adapterOrFactory || null;
}

export function resetPlatformAdapter() {
  registeredAdapter = null;
}

export function getPlatformHost(win) {
  const targetWin = resolveDefaultWindow(win);

  if(registeredAdapter) {
    const resolved = typeof registeredAdapter === 'function'
      ? registeredAdapter(targetWin)
      : registeredAdapter;
    if(resolved) {
      return createPlatformHost(resolved);
    }
  }

  if(isElectronHost(targetWin)) {
    return createElectronAdapter(targetWin);
  }
  if(isAndroidHost(targetWin)) {
    return createAndroidAdapter(targetWin);
  }
  if(isIosHost(targetWin)) {
    return createIosAdapter(targetWin);
  }
  return createWebAdapter(targetWin);
}

export function getPlatformId(win) {
  return getPlatformHost(win).id;
}

export function isNativeDesktop(win) {
  const host = getPlatformHost(win);
  return host.isNative && host.isDesktop;
}

export function isNativeMobile(win) {
  const host = getPlatformHost(win);
  return host.isNative && host.isMobile;
}

export function isNativeHost(win) {
  return getPlatformHost(win).isNative;
}

export function hasPlatformCapability(capability, win) {
  return Boolean(getPlatformHost(win).capabilities?.[capability]);
}

export function getPlatformShell(win) {
  return getPlatformHost(win).shell;
}

export function getPlatformWindow(win) {
  return getPlatformHost(win).window;
}

export function getPlatformMultimodal(win) {
  return getPlatformHost(win).multimodal;
}

export function getPlatformBridge(win) {
  return getPlatformHost(win).bridge;
}

export function getPlatformAutomation(win) {
  return getPlatformHost(win).automation;
}

export function isElectronPipSupported() {
  const host = getPlatformHost();
  return Boolean(host.isNative && host.isDesktop && host.pip?.supported);
}

export function getPlatformPip(win) {
  return getPlatformHost(win).pip;
}

export function getPlatformPrefs(win) {
  return getPlatformHost(win).prefs;
}

export function getPlatformDownloads(win) {
  return getPlatformHost(win).downloads;
}

export function getPlatformSpellcheck(win) {
  return getPlatformHost(win).spellcheck;
}

export function getPlatformProxy(win) {
  return getPlatformHost(win).proxy;
}

export function getPlatformPopout(win) {
  return getPlatformHost(win).popout;
}

export function getPlatformMediaTranscode(win) {
  return getPlatformHost(win).mediaTranscode;
}

export function getPlatformLocale(win) {
  return getPlatformHost(win).locale;
}

export function getPlatformSystemFormatting(win) {
  return getPlatformLocale(win)?.getSystemFormatting?.() || null;
}

export function openPlatformExternalUrl(url, win) {
  return getPlatformShell(win).openExternal?.(url);
}

export function savePlatformFile(options, win) {
  return getPlatformShell(win).saveFile?.(options);
}

export function copyPlatformText(text, win) {
  return getPlatformShell(win).copyText?.(text);
}

export {
  DEFAULT_CAPABILITIES,
  PLATFORM_CAPABILITIES,
  PLATFORM_IDS,
  createPlatformHost,
  isSafeHostObject,
  requestPersistentStorage
};
