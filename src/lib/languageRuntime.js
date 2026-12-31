import {HOST_EVENTS} from '@/host/eventNames';

const noop = () => {};

export function createLanguageRuntime(options) {
  const listeners = new Map();
  let unsubscribeEvents = noop;

  const notify = (event) => {
    const update = {
      ...event,
      snapshot: options.getSnapshot()
    };
    [...listeners.keys()].forEach((listener) => listener(update));
  };

  const stop = () => {
    unsubscribeEvents();
    unsubscribeEvents = noop;
  };

  const start = () => {
    const unsubscribeLanguageChange = options.subscribeEvent(HOST_EVENTS.LANGUAGE_CHANGE, (languageCode) => {
      notify({reason: 'language_change', languageCode});
    });
    const unsubscribeLanguageApply = options.subscribeEvent(HOST_EVENTS.LANGUAGE_APPLY, () => {
      notify({reason: 'language_apply'});
    });
    unsubscribeEvents = () => {
      unsubscribeLanguageChange();
      unsubscribeLanguageApply();
    };
  };

  return {
    getSnapshot: options.getSnapshot,
    subscribe(listener) {
      const subscriptionCount = listeners.get(listener) || 0;
      listeners.set(listener, subscriptionCount + 1);
      if(!subscriptionCount && listeners.size === 1) {
        start();
      }

      let subscribed = true;
      return () => {
        if(!subscribed) {
          return;
        }
        subscribed = false;
        const nextSubscriptionCount = listeners.get(listener) - 1;
        if(nextSubscriptionCount) {
          listeners.set(listener, nextSubscriptionCount);
          return;
        }
        listeners.delete(listener);
        if(!listeners.size) {
          stop();
        }
      };
    }
  };
}
