import {PEER_FULL_TTL} from '@appManagers/constants';
import apiManagerProxy from '@lib/apiManagerProxy';
import {createAppSettingsContract} from '@lib/appSettingsContract';
import I18n from '@lib/langPack';
import rootScope from '@lib/rootScope';

const fullPeers = new Map();
const fullPeerPromises = new Map();

function subscribeRootScope(name, listener) {
  rootScope.addEventListener(name, listener);
  return () => rootScope.removeEventListener(name, listener);
}

function loadFullPeer(peerId, overwrite = false) {
  const current = fullPeerPromises.get(peerId);
  if(current && !overwrite) {
    return current;
  }
  const promise = rootScope.managers.appProfileManager.getProfileByPeerId(peerId, overwrite)
  .then((fullPeer) => {
    fullPeers.set(peerId, fullPeer);
    return fullPeer;
  })
  .finally(() => {
    if(fullPeerPromises.get(peerId) === promise) {
      fullPeerPromises.delete(peerId);
    }
  });
  fullPeerPromises.set(peerId, promise);
  return promise;
}

export function createPeerTranslationSources() {
  const appSettings = createAppSettingsContract();
  return {
    getAppConfig: () => apiManagerProxy.getState()?.appConfig,
    getFullPeer: (peerId) => fullPeers.get(peerId),
    getLanguageSnapshot: I18n.getSnapshot,
    getPeer: (peerId) => apiManagerProxy.getPeer(peerId),
    getPremium: () => rootScope.premium,
    getSettings: appSettings.getSnapshot,
    setSetting: appSettings.setPath,
    subscribeAppState: (listener) => subscribeRootScope('app_state_cache_update', listener),
    subscribeFullPeer(peerId, listener) {
      const update = (updatedPeerId) => {
        if(updatedPeerId !== peerId) {
          return;
        }
        loadFullPeer(peerId).then(listener);
      };
      const unsubscribe = subscribeRootScope('peer_full_update', update);
      const interval = setInterval(() => loadFullPeer(peerId, true).then(listener), PEER_FULL_TTL);
      queueMicrotask(() => loadFullPeer(peerId).then(listener));
      return () => {
        clearInterval(interval);
        unsubscribe();
      };
    },
    subscribeLanguage: (listener) => I18n.subscribe(listener),
    subscribePeer: (listener) => subscribeRootScope('peer_cache_update', listener),
    subscribePremium: (listener) => subscribeRootScope('premium_toggle', listener),
    subscribeSettings: (listener) => subscribeRootScope('settings_updated', listener)
  };
}
