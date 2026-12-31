import backend from '@backend';
import {createObservableSnapshot} from '@helpers/observableSnapshot';
import {createPeerTranslationSources} from '@lib/peerTranslationSources';
import {getPeerLanguage, subscribePeerLanguage} from '@stores/peerLanguage';

function snapshotsEqual(left, right) {
  return left.peerLanguage === right.peerLanguage &&
    left.language === right.language &&
    left.enabled === right.enabled &&
    left.shouldShow === right.shouldShow &&
    left.canTranslate === right.canTranslate &&
    left.canTranslateManually === right.canTranslateManually;
}

function createDefaultSources(peerId) {
  return {
    ...createPeerTranslationSources(),
    getPeerLanguage: () => getPeerLanguage(peerId, true),
    subscribePeerLanguage: (listener) => subscribePeerLanguage(peerId, listener, true)
  };
}

export function createPeerTranslationController(peerId, sources = createDefaultSources(peerId)) {
  let started = false;
  let subscriberCount = 0;
  let unsubscribeSources = [];

  const areTranslationsAvailable = (manual = false) => {
    const appConfig = sources.getAppConfig();
    if(appConfig?.freeze_since_date) {
      return false;
    }
    return (manual ? appConfig?.translations_manual_enabled : appConfig?.translations_auto_enabled) === 'enabled';
  };
  const canTranslate = (manual = false) => {
    if(!areTranslationsAvailable(manual)) {
      return false;
    }
    if(manual) {
      return true;
    }
    return sources.getPremium() || backend.model.peer.hasAutotranslation(sources.getPeer());
  };
  const computeSnapshot = () => {
    const settings = sources.getSettings();
    const peerLanguage = sources.getPeerLanguage();
    const automaticTranslationAvailable = canTranslate();
    let shouldShow;
    if(automaticTranslationAvailable && peerLanguage && settings.translations.enabled) {
      const fullPeer = sources.getFullPeer(peerId);
      shouldShow = !!fullPeer &&
        !backend.model.peer.isTranslationsDisabled(fullPeer) &&
        !settings.translations.doNotTranslate.includes(peerLanguage);
    }
    return {
      peerLanguage,
      language: settings.translations.peers[peerId] || sources.getLanguageSnapshot().normalizedLanguageCode,
      enabled: !!(automaticTranslationAvailable &&
        settings.translations.enabled &&
        settings.translations.enabledPeers[peerId] &&
        shouldShow),
      shouldShow,
      canTranslate: automaticTranslationAvailable,
      canTranslateManually: canTranslate(true)
    };
  };
  const state = createObservableSnapshot(computeSnapshot(), {equals: snapshotsEqual});
  const refresh = () => {
    state.setSnapshot(computeSnapshot());
  };
  const stop = () => {
    unsubscribeSources.forEach((unsubscribe) => unsubscribe());
    unsubscribeSources = [];
    started = false;
    sources.onIdle?.();
  };
  const start = () => {
    if(started) {
      return;
    }
    started = true;
    unsubscribeSources = [
      sources.subscribeAppState(refresh),
      sources.subscribeFullPeer(peerId, refresh),
      sources.subscribeLanguage(refresh),
      sources.subscribePeer((updatedPeerId) => {
        if(updatedPeerId === undefined || updatedPeerId === peerId) {
          refresh();
        }
      }),
      sources.subscribePeerLanguage(refresh),
      sources.subscribePremium(refresh),
      sources.subscribeSettings(refresh)
    ];
    refresh();
  };
  const read = () => started ? state.getSnapshot() : computeSnapshot();

  return {
    areTranslationsAvailable,
    canTranslate,
    enabled: () => read().enabled,
    getSnapshot: read,
    language: () => read().language,
    peerLanguage: () => read().peerLanguage,
    setLanguage: (language) => sources.setSetting(['translations', 'peers', peerId], language),
    shouldShow: () => read().shouldShow,
    subscribe(listener) {
      if(!subscriberCount) {
        start();
      }
      subscriberCount += 1;
      const unsubscribeState = state.subscribe(listener);
      let subscribed = true;
      return () => {
        if(!subscribed) {
          return;
        }
        subscribed = false;
        unsubscribeState();
        subscriberCount -= 1;
        if(!subscriberCount) {
          stop();
        }
      };
    },
    toggle: (enabled) => sources.setSetting([
      'translations',
      'enabledPeers',
      peerId
    ], enabled ? true : undefined)
  };
}

const controllers = new Map();

export default function getPeerTranslation(peerId) {
  let controller = controllers.get(peerId);
  if(!controller) {
    const sources = {
      ...createDefaultSources(peerId),
      onIdle: () => {
        if(controllers.get(peerId) === controller) {
          controllers.delete(peerId);
        }
      }
    };
    controller = createPeerTranslationController(peerId, sources);
    controllers.set(peerId, controller);
  }
  return controller;
}
