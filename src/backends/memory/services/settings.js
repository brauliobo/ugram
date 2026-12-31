import {BACKEND_EVENTS} from '@backend/contract/events';
import {buildService} from './helpers';

export function createMemorySettingsService(store, events, context) {
  const getStateSnapshot = () => Object.freeze(Object.fromEntries(store.state.entries()));

  return buildService('settings', context, {
    getState: () => getStateSnapshot(),
    pushToState: (key, value) => {
      const saved = store.setStateKey(key, value);
      events.dispatch(BACKEND_EVENTS.SETTINGS_UPDATED, {key, value: saved});
      return saved;
    },
    setByKey: (key, value) => {
      const saved = store.setStateKey(key, value);
      events.dispatch(BACKEND_EVENTS.SETTINGS_UPDATED, {key, value: saved});
      return saved;
    },
    subscribeState: (listener) => {
      store.stateSubscribers.add(listener);
      return () => store.stateSubscribers.delete(listener);
    },
    subscribeCommonSettings: (listener) => {
      store.commonSettingsSubscribers.add(listener);
      return () => store.commonSettingsSubscribers.delete(listener);
    }
  }, {
    peekState: () => getStateSnapshot(),
    peekCommonSettings: () => store.getCommonSettings()
  });
}
