import {createAppSettingsContract} from '@lib/appSettingsContract';
import I18n from '@lib/langPack';
import {getCachedFullPeer, getFullPeerAccessor} from '@stores/fullPeers';
import backend, {BACKEND_EVENTS} from '@backend';

export function createPeerTranslationSources() {
  const appSettings = createAppSettingsContract();
  return {
    getAvailability: () => backend.session.peekAvailability(),
    getFreeze: () => backend.session.peekFreeze(),
    getFullPeer: getCachedFullPeer,
    getLanguageSnapshot: I18n.getSnapshot,
    getPeer: (peerId) => backend.peers.peek(peerId),
    getPremium: () => backend.session.peekPremium(),
    getSettings: appSettings.getSnapshot,
    setSetting: appSettings.setPath,
    subscribeSessionConfig: (listener) => backend.events.on(BACKEND_EVENTS.SESSION_CONFIG_UPDATE, listener),
    subscribeFullPeer(peerId, listener) {
      return getFullPeerAccessor(peerId).subscribe(listener);
    },
    subscribeLanguage: (listener) => I18n.subscribe(listener),
    subscribePeer: (listener) => backend.events.on(BACKEND_EVENTS.PEER_CACHE_UPDATE, listener),
    subscribePremium: (listener) => backend.events.on(BACKEND_EVENTS.PREMIUM_TOGGLE, listener),
    subscribeSettings: (listener) => backend.events.on(BACKEND_EVENTS.SETTINGS_UPDATED, listener)
  };
}
