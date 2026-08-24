import rootScope from '@lib/rootScope';
import subscribeToRootScopeEvent from '@lib/subscribeToRootScopeEvent';

let registeredSource;

function requireSource(source) {
  const resolved = source || registeredSource;
  if(!resolved) {
    throw new Error('App settings source has not been registered');
  }

  return resolved;
}

export function createAppSettingsSnapshot(settings) {
  return structuredClone(settings);
}

export function registerAppSettingsSource(source) {
  if(registeredSource && registeredSource !== source) {
    throw new Error('App settings source is already registered');
  }

  registeredSource = source;
}

export function createAppSettingsContract(source, eventSource = rootScope) {
  const getSource = () => requireSource(source);
  const set = source ? source.set : (...args) => getSource().set(...args);

  return {
    getSnapshot: () => createAppSettingsSnapshot(getSource().get()),
    set,
    setPath(path, value) {
      return getSource().set(...path, value);
    },
    subscribe(listener, lifecycle) {
      return subscribeToRootScopeEvent('settings_updated', ({key, value, settings}) => listener({
        key,
        value,
        settings: createAppSettingsSnapshot(settings)
      }), lifecycle, eventSource);
    }
  };
}
