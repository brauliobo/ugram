import {mediaStore, startMediaStore, upgradeMediaStorage} from '@lib/files/mediaStore';
import {joinDeepPath, splitDeepPath} from '@helpers/object/setDeepProperty';
import getDeepProperty from '@helpers/object/getDeepProperty';
import {registerAppSettingsSource} from '@lib/appSettingsContract';
import userPreferences, {arePreferenceValuesEqual} from '@lib/userPreferences';
import {MOUNT_CLASS_TO} from '@config/debug';
import backend, {BACKEND_EVENTS} from '@backend';
import host from '@/host';

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function shallowCloneObjectTree(value) {
  if(Array.isArray(value)) {
    return value.slice();
  }
  if(!isPlainObject(value)) {
    return value;
  }
  const clone = {};
  for(const key of Object.keys(value)) {
    clone[key] = shallowCloneObjectTree(value[key]);
  }
  return clone;
}

function setValueAtPath(settings, keys, value) {
  let target = settings;
  let createdIntermediate = false;
  for(const key of keys.slice(0, -1)) {
    if(target[key] === undefined || target[key] === null) {
      target[key] = {};
      createdIntermediate = true;
    }
    target = target[key];
  }

  const key = keys.at(-1);
  const hadKey = !createdIntermediate && Object.prototype.hasOwnProperty.call(target, key);
  const previousValue = target[key];
  const nextValue = typeof value === 'function' ? value(previousValue) : value;
  if(hadKey && arePreferenceValuesEqual(previousValue, nextValue)) {
    return {changed: false, value: previousValue};
  }
  target[key] = nextValue;
  return {changed: true, value: nextValue};
}

function hasObjectPatchChanges(target, patch) {
  for(const key of Object.keys(patch)) {
    if(!Object.prototype.hasOwnProperty.call(target, key) || !arePreferenceValuesEqual(target[key], patch[key])) {
      return true;
    }
  }
  return false;
}

function createAppSettingsSource() {
  const settings = {};
  const listeners = new Set();

  // Seed synchronously from persisted user preferences before worker/IDB hydrates
  // so cold start immediately honors choices like showArchiveInChatList = false.
  userPreferences.applySettingsToObject(settings);

  const publish = (keys, value) => {
    const update = {keys, settings, value};
    [...listeners].forEach((listener) => listener(update));
    return update;
  };

  const apply = (...args) => {
    if(args.length === 1 && typeof args[0] === 'object') {
      const patch = args[0];
      if(!patch || !hasObjectPatchChanges(settings, patch)) {
        return patch;
      }
      Object.assign(settings, patch);
      publish([], patch);
      return patch;
    }

    const keys = args.slice(0, -1);
    const {changed, value} = setValueAtPath(settings, keys, args.at(-1));
    if(changed) {
      publish(keys, value);
    }
    return value;
  };

  const persistLocalPreference = (keys, value) => {
    if(keys.length) {
      userPreferences.setSetting(keys, value, {silent: true});
      return;
    }
    if(isPlainObject(value)) {
      for(const [entryKey, entryValue] of Object.entries(value)) {
        userPreferences.setSetting([entryKey], entryValue, {silent: true});
      }
    }
  };

  const set = (...args) => {
    const keys = args.slice(0, -1);
    const value = apply(...args);
    persistLocalPreference(keys, keys.length ? value : settings);
    return host.state.setByKey(joinDeepPath('settings', ...keys), keys.length ? value : settings);
  };

  const setSilent = (...args) => {
    apply(...args);
  };

  const hydrateExternal = (incomingSettings, hydrateOptions = {}) => {
    if(!isPlainObject(incomingSettings)) {
      return settings;
    }
    const defaults = hydrateOptions.defaults ?? backend.model.localSettings.defaults();
    userPreferences.seedSettingsFromObject(incomingSettings, defaults);

    const merged = shallowCloneObjectTree(incomingSettings);
    const reconciled = userPreferences.applySettingsToObject(merged);
    if(hasObjectPatchChanges(settings, merged)) {
      Object.assign(settings, merged);
      publish([], settings);
    }

    if(hydrateOptions.repairWorker && reconciled.changedPaths.length) {
      for(const path of reconciled.changedPaths) {
        void Promise.resolve(
          host.state.setByKey(joinDeepPath('settings', ...path), getDeepProperty(settings, path))
        ).catch(() => {});
      }
    }
    return settings;
  };

  const applyExternalUpdate = (keys, value) => {
    if(!Array.isArray(keys) || !keys.length) {
      return hydrateExternal(value);
    }

    const effective = userPreferences.getEffectiveSetting(keys);
    if(effective.found && !arePreferenceValuesEqual(effective.value, value)) {
      return effective.value;
    }

    const reconciledValue = userPreferences.overlayDescendantSettings(keys, value);
    const {changed, value: next} = setValueAtPath(settings, keys, reconciledValue);
    if(changed) {
      publish(keys, next);
    }
    return next;
  };

  userPreferences.subscribeSettings(({source}) => {
    if(source !== 'storage') {
      return;
    }
    const {changedPaths} = userPreferences.applySettingsToObject(settings);
    for(const path of changedPaths) {
      publish(path, getDeepProperty(settings, path));
    }
  });

  return {
    get: () => settings,
    set,
    setSilent,
    hydrateExternal,
    applyExternalUpdate,
    subscribe(listener) {
      listeners.add(listener);
      let subscribed = true;
      return () => {
        if(!subscribed) {
          return;
        }

        subscribed = false;
        listeners.delete(listener);
      };
    }
  };
}

export const appSettingsSource = createAppSettingsSource();
export const appSettings = appSettingsSource.get();
export const setAppSettings = appSettingsSource.set;
export const setAppSettingsSilent = appSettingsSource.setSilent;
export const hydrateAppSettingsExternal = appSettingsSource.hydrateExternal;
export const applyAppSettingsExternalUpdate = appSettingsSource.applyExternalUpdate;
export const useAppSettings = () => [appSettings, setAppSettings];

export function persistStateByKey(stateKey, value) {
  const parts = splitDeepPath(stateKey);
  if(parts[0] === 'settings' && parts.length > 1) {
    return setAppSettings(...parts.slice(1), value);
  }
  return host.state.setByKey(stateKey, value);
}

let appSettingsBackendUnsubscribes = null;

export function initAppSettingsBackendSync() {
  if(appSettingsBackendUnsubscribes) {
    return () => disposeAppSettingsBackendSync();
  }
  const initialCommonSettings = host.state.peekCommonSettings();
  if(initialCommonSettings) {
    hydrateAppSettingsExternal(initialCommonSettings);
  }
  const evict = () => mediaStore({action: 'evict'}).catch(console.error);
  void upgradeMediaStorage().catch(console.error);
  void startMediaStore(appSettings).catch(console.error);
  const interval = setInterval(evict, 3600000);
  appSettingsBackendUnsubscribes = [
    () => clearInterval(interval),
    appSettingsSource.subscribe(({keys}) => {
      if(!keys.length || keys[0] === 'cacheSize' || keys[0] === 'cacheTTL') void evict();
    }),
    host.state.subscribeCommonSettings(({value}) => {
      hydrateAppSettingsExternal(value);
    }),
    backend.events.on(BACKEND_EVENTS.SETTINGS_UPDATED, ({key, settings}) => {
      const path = splitDeepPath(key).slice(1);
      applyAppSettingsExternalUpdate(path, path.length ? getDeepProperty(settings, path) : settings);
    })
  ];
  return () => disposeAppSettingsBackendSync();
}

export function disposeAppSettingsBackendSync() {
  if(!appSettingsBackendUnsubscribes) {
    return;
  }
  const toRun = appSettingsBackendUnsubscribes;
  appSettingsBackendUnsubscribes = null;
  for(const unsubscribe of toRun) {
    unsubscribe();
  }
}

registerAppSettingsSource(appSettingsSource);
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.useAppSettings = useAppSettings);
