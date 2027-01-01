import {createAppSettingsContract} from '@lib/appSettingsContract';
import I18n from '@lib/langPack';
import rootScope from '@lib/rootScope';
import {getCachedFullPeer, getFullPeerAccessor} from '@stores/fullPeers';
import backend, {BACKEND_EVENTS} from '@backend';

function subscribeRootScope(name, listener) {
  rootScope.addEventListener(name, listener);
  return () => rootScope.removeEventListener(name, listener);
}

export function createPeerTranslationSources() {
  const appSettings = createAppSettingsContract();
  return {
    getAvailability: () => backend.session.peekAvailability(),
    getFreeze: () => backend.session.peekFreeze(),
    getFullPeer: getCachedFullPeer,
    getLanguageSnapshot: I18n.getSnapshot,
    getPeer: (peerId) => backend.peers.peekPeer(peerId),
    getPremium: () => backend.session.peekPremium(),
    getSettings: appSettings.getSnapshot,
    setSetting: appSettings.setPath,
    subscribeSessionConfig: (listener) => backend.events.on(BACKEND_EVENTS.SESSION_CONFIG_UPDATE, listener),
    subscribeFullPeer(peerId, listener) {
      return getFullPeerAccessor(peerId).subscribe(listener);
    },
    subscribeLanguage: (listener) => I18n.subscribe(listener),
    subscribePeer: (listener) => subscribeRootScope('peer_cache_update', listener),
    subscribePremium: (listener) => subscribeRootScope('premium_toggle', listener),
    subscribeSettings: (listener) => subscribeRootScope('settings_updated', listener)
  };
}
