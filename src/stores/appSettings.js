import {joinDeepPath} from '@helpers/object/setDeepProperty';
import getDeepProperty from '@helpers/object/getDeepProperty';
import rootScope from '@lib/rootScope';
import {registerAppSettingsSource} from '@lib/appSettingsContract';
import {MOUNT_CLASS_TO} from '@config/debug';

function setValueAtPath(settings, keys, value) {
  let target = settings;
  for(const key of keys.slice(0, -1)) {
    target = target[key] ?? (target[key] = {});
  }

  const key = keys.at(-1);
  const previousValue = target[key];
  target[key] = typeof value === 'function' ? value(previousValue) : value;
  return target[key];
}

export function createAppSettingsSource(persist = (key, value) =>
  rootScope.managers.appStateManager.setByKey(key, value)) {
  const settings = {};
  const listeners = new Set();

  const publish = (keys, value) => {
    const update = {keys, settings, value};
    [...listeners].forEach((listener) => listener(update));
    return update;
  };

  const apply = (...args) => {
    if(args.length === 1 && typeof args[0] === 'object') {
      Object.assign(settings, args[0]);
      publish([], args[0]);
      return args[0];
    }

    const keys = args.slice(0, -1);
    const value = setValueAtPath(settings, keys, args.at(-1));
    publish(keys, value);
    return value;
  };

  const set = (...args) => {
    const keys = args.slice(0, -1);
    const value = apply(...args);
    return persist(joinDeepPath('settings', ...keys), keys.length ? value : settings);
  };

  const setSilent = (...args) => {
    apply(...args);
  };

  return {
    get: () => settings,
    getAtPath: (...keys) => getDeepProperty(settings, keys),
    set,
    setSilent,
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
export const useAppSettings = () => [appSettings, setAppSettings];

registerAppSettingsSource(appSettingsSource);
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.useAppSettings = useAppSettings);
