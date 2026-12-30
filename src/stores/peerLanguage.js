import apiManagerProxy from '@lib/apiManagerProxy';
import detectLanguage from '@lib/tinyld/detect';
import I18n from '@lib/langPack';
import rootScope from '@lib/rootScope';
import {createAppSettingsContract} from '@lib/appSettingsContract';
import isOwnMessage from '@appManagers/utils/messages/isOwnMessage';

// https://core.telegram.org/api/translation
export const MIN_TOTAL_PROCESSED_MESSAGES = 8;
export const MIN_FOREIGN_PERCENTAGE = 0.65;

function haveSameArray(a, b) {
  if(a === b) return true;
  if(!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  for(let i = 0; i < a.length; i++) {
    if(a[i] !== b[i]) return false;
  }
  return true;
}

function haveSameSet(a, b) {
  if(a === b) return true;
  if(!a || !b || a.size !== b.size) return false;
  for(const item of a) {
    if(!b.has(item)) return false;
  }
  return true;
}

function createEmptyPeerLanguageState() {
  return {
    messages: new Map(),
    languages: new Map(),
    language: undefined,
    total: 0,
    totalForeign: 0,
    isFull: false
  };
}

function createDefaultSources() {
  const appSettings = createAppSettingsContract();
  return {
    detectLanguage,
    getBrowserLanguage: () => navigator.language.split('-')[0],
    getLanguageSnapshot: I18n.getSnapshot,
    getMessage: (peerId, mid) => apiManagerProxy.getMessageByPeer(peerId, mid),
    getMyId: () => rootScope.myId,
    getSettings: appSettings.getSnapshot,
    subscribeLanguage: (listener) => I18n.subscribe(({snapshot}) => listener(snapshot)),
    subscribeSettings(listener) {
      let lastDoNotTranslate = appSettings.getSnapshot()?.translations?.doNotTranslate;
      const onSettings = ({key, settings}) => {
        if(key && key !== 'settings' && !key.includes('translations')) {
          return;
        }
        const nextDoNotTranslate = settings?.translations?.doNotTranslate;
        if(haveSameArray(lastDoNotTranslate, nextDoNotTranslate)) {
          return;
        }
        lastDoNotTranslate = Array.isArray(nextDoNotTranslate) ? nextDoNotTranslate.slice() : nextDoNotTranslate;
        listener(settings);
      };
      rootScope.addEventListener('settings_updated', onSettings);
      return () => rootScope.removeEventListener('settings_updated', onSettings);
    }
  };
}

export function createPeerLanguageController(sources = createDefaultSources()) {
  const peerStates = new Map();
  const peerListeners = new Map();
  let started = false;
  let myLanguages;

  const getState = (peerId) => peerStates.get(peerId);
  const getSnapshot = (peerId, onlyIfForeign = false) => {
    const current = getState(peerId);
    if(!current || (current.total < MIN_TOTAL_PROCESSED_MESSAGES && !current.isFull)) {
      return undefined;
    }
    if(onlyIfForeign && current.totalForeign / current.total < MIN_FOREIGN_PERCENTAGE) {
      return undefined;
    }
    return current.language;
  };
  const notify = (peerId) => {
    peerListeners.get(peerId)?.forEach((entry) => {
      const next = getSnapshot(peerId, entry.onlyIfForeign);
      if(next === entry.lastValue) {
        return;
      }
      entry.lastValue = next;
      entry.listener(next);
    });
  };
  const rebuildMyLanguages = (settings = sources.getSettings(), language = sources.getLanguageSnapshot()) => {
    const nextLanguages = new Set([
      ...(settings?.translations?.doNotTranslate || []),
      sources.getBrowserLanguage(),
      language.normalizedLanguageCode
    ]);
    if(myLanguages && haveSameSet(myLanguages, nextLanguages)) {
      return;
    }
    myLanguages = nextLanguages;
    peerStates.forEach((current, peerId) => {
      let totalForeign = 0;
      current.languages.forEach((count, code) => {
        if(!myLanguages.has(code)) {
          totalForeign += count;
        }
      });
      if(current.totalForeign !== totalForeign) {
        current.totalForeign = totalForeign;
        notify(peerId);
      }
    });
  };
  const start = () => {
    if(started) {
      return;
    }
    started = true;
    rebuildMyLanguages();
    sources.subscribeSettings((settings) => rebuildMyLanguages(settings));
    sources.subscribeLanguage((language) => rebuildMyLanguages(undefined, language));
  };
  const ensureState = (peerId) => {
    start();
    let current = getState(peerId);
    if(!current) {
      current = createEmptyPeerLanguageState();
      peerStates.set(peerId, current);
    }
    return current;
  };

  return {
    getPeerLanguage(peerId, onlyIfForeign = false) {
      start();
      return getSnapshot(peerId, onlyIfForeign);
    },
    async processMessage(peerId, mid, message) {
      const current = ensureState(peerId);
      if(current.messages.has(mid)) {
        return;
      }
      const targetMessage = message ?? sources.getMessage(peerId, mid);
      if(!targetMessage) {
        return;
      }
      // * a chat is in the language the others write in: one's own messages, translated as theirs are, say nothing of it
      // * (a channel's posts are the channel's, whoever wrote them)
      const myId = sources.getMyId ? sources.getMyId() : rootScope.myId;
      if(isOwnMessage(targetMessage, myId) && !targetMessage.pFlags?.post) {
        return;
      }
      const text = targetMessage.message;
      if(!text) {
        return;
      }
      const language = await sources.detectLanguage(text);
      const latest = ensureState(peerId);
      if(latest.messages.has(mid)) {
        return;
      }
      latest.messages.set(mid, language);
      const languageCount = (latest.languages.get(language) || 0) + 1;
      latest.languages.set(language, languageCount);
      latest.total += 1;
      if(!myLanguages.has(language)) {
        latest.totalForeign += 1;
      }
      if((latest.languages.get(latest.language) || 0) < languageCount) {
        latest.language = language;
      }
      notify(peerId);
    },
    setLoaded(peerId) {
      const current = ensureState(peerId);
      if(!current.isFull) {
        current.isFull = true;
        notify(peerId);
      }
    },
    subscribe(peerId, listener, onlyIfForeign = false) {
      start();
      const listeners = peerListeners.get(peerId) || new Set();
      const entry = {
        lastValue: getSnapshot(peerId, onlyIfForeign),
        listener,
        onlyIfForeign
      };
      listeners.add(entry);
      peerListeners.set(peerId, listeners);
      let subscribed = true;
      return () => {
        if(!subscribed) {
          return;
        }
        subscribed = false;
        listeners.delete(entry);
        if(!listeners.size) {
          peerListeners.delete(peerId);
        }
      };
    }
  };
}

let controller;
const getController = () => controller ||= createPeerLanguageController();

export function getPeerLanguage(peerId, onlyIfForeign) {
  return getController().getPeerLanguage(peerId, onlyIfForeign);
}

export function subscribePeerLanguage(peerId, listener, onlyIfForeign) {
  return getController().subscribe(peerId, listener, onlyIfForeign);
}

export function setPeerLanguageLoaded(peerId) {
  getController().setLoaded(peerId);
}

export function processMessageForTranslation(peerId, mid, message) {
  return getController().processMessage(peerId, mid, message);
}
