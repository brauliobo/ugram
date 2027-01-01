import objectUrlRegistry from '@lib/mainWorker/objectUrlRegistry';
import SharedObjectUrlCache, {SHARED_OBJECT_URL_CACHE_LIMITS, touchSharedObjectURLs} from '@lib/mainWorker/sharedObjectUrlCache';
import {STATE_INIT, SETTINGS_INIT} from '@config/state';
import tabId from '@config/tabId';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';
import setDeepProperty, {splitDeepPath} from '@helpers/object/setDeepProperty';
import {createObservableSnapshot} from '@helpers/observableSnapshot';
import {setHistorySource, setHostOperations} from '@/host/runtime';
import {connectHostEvents, localEventOperations} from '@/host/events';

function createPageObjectUrls() {
  const updates = createObservableSnapshot();
  const cache = new SharedObjectUrlCache({
    getOwner: (owner) => owner,
    ...SHARED_OBJECT_URL_CACHE_LIMITS.backgrounds,
    onEvict: (owner, previousUrl) => updates.setSnapshot({owner, previousUrl})
  });
  return {
    create: async({owner, blob}) => cache.getOrCreate(owner, blob),
    release: ({owner, url}) => cache.delete(owner, url),
    set: ({owner, url}) => cache.adopt(owner, url),
    onUpdated: updates.subscribe,
    touch: touchSharedObjectURLs,
    updatePins: (pins) => objectUrlRegistry.updateObjectURLPins(pins, window)
  };
}

function createPageState(authState) {
  const state = structuredClone({...STATE_INIT, authState, settings: SETTINGS_INIT});
  const changes = createObservableSnapshot();
  const settings = createObservableSnapshot();
  async function setByKey(key, value) {
    setDeepProperty(state, key, value);
    const path = splitDeepPath(key);
    changes.setSnapshot({paths: [path]});
    if(path[0] === 'settings') settings.setSnapshot({value: state.settings});
  }
  return {
    get: async() => structuredClone(state),
    peek: () => state,
    peekCommonSettings: () => state.settings,
    push: setByKey,
    setByKey,
    subscribe: changes.subscribe,
    subscribeCommonSettings: settings.subscribe
  };
}

function createPageTabs() {
  const tab = {id: tabId, accountNumber: getCurrentAccount(), chatPeerIds: [], idleStartTime: 0};
  return {
    peekState: () => tab,
    peekAllStates: () => [tab],
    peekHasOpenFor: (accountNumber) => tab.accountNumber === accountNumber,
    peekOpenCount: () => 1,
    peekPreviousAppVersion: () => tab.previousAppVersion,
    updateState(key, value) {
      tab[key] = value;
    },
    consumePendingShare() {
      const share = tab.share;
      delete tab.share;
      return share;
    }
  };
}

export const pageHost = Object.freeze({
  startRemote(operations, source) {
    setHostOperations(operations);
    connectHostEvents(source);
  },
  startLocal({history, authState, downloads}) {
    setHistorySource(history);
    setHostOperations({
      downloads,
      events: localEventOperations,
      objectUrls: createPageObjectUrls(),
      state: createPageState(authState),
      tabs: createPageTabs(),
      workers: {
        setInterval: window.setInterval.bind(window),
        clearInterval: window.clearInterval.bind(window),
        registerThreaded({createWorker, superMessagePort}) {
          superMessagePort.addEventListener('port', (_, source, event) => event.ports[0].close());
          superMessagePort.attachPort(createWorker());
        },
        peekIsServiceWorkerOnline: () => Boolean(navigator.serviceWorker?.controller)
      }
    });
    return {loadAccount: async() => ({authState})};
  }
});
