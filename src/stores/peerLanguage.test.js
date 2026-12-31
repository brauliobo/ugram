vi.mock('@lib/apiManagerProxy', () => ({default: {getMessageByPeer: vi.fn()}}));
vi.mock('@lib/tinyld/detect', () => ({default: vi.fn()}));
vi.mock('@lib/langPack', () => ({
  default: {
    getSnapshot: () => ({normalizedLanguageCode: 'en'}),
    subscribe: () => () => {}
  }
}));
vi.mock('@lib/rootScope', () => ({
  default: {
    addEventListener: vi.fn(),
    removeEventListener: vi.fn()
  }
}));
vi.mock('@lib/appSettingsContract', () => ({
  createAppSettingsContract: () => ({
    getSnapshot: () => ({translations: {doNotTranslate: []}})
  })
}));

import {createPeerLanguageController, MIN_TOTAL_PROCESSED_MESSAGES} from '@stores/peerLanguage';

function createSources() {
  let language = {normalizedLanguageCode: 'en'};
  let settings = {translations: {doNotTranslate: []}};
  const languageListeners = new Set();
  const settingsListeners = new Set();
  const messages = new Map();
  return {
    detectLanguage: vi.fn(async () => 'es'),
    getBrowserLanguage: () => 'en',
    getLanguageSnapshot: () => language,
    getMessage: (_peerId, mid) => messages.get(mid),
    getMyId: () => 0,
    getSettings: () => settings,
    messages,
    setLanguage(next) {
      language = next;
      languageListeners.forEach((listener) => listener(language));
    },
    setSettings(next) {
      settings = next;
      settingsListeners.forEach((listener) => listener(settings));
    },
    subscribeLanguage(listener) {
      languageListeners.add(listener);
      return () => languageListeners.delete(listener);
    },
    subscribeSettings(listener) {
      settingsListeners.add(listener);
      return () => settingsListeners.delete(listener);
    }
  };
}

describe('peer language controller', () => {
  it('deduplicates async message processing and applies the foreign threshold', async () => {
    const sources = createSources();
    const controller = createPeerLanguageController(sources);
    for(let mid = 1; mid <= MIN_TOTAL_PROCESSED_MESSAGES; mid += 1) {
      sources.messages.set(mid, {message: `mensaje ${mid}`});
    }

    await Promise.all([
      controller.processMessage(10, 1),
      controller.processMessage(10, 1)
    ]);
    for(let mid = 2; mid < MIN_TOTAL_PROCESSED_MESSAGES; mid += 1) {
      await controller.processMessage(10, mid);
    }
    expect(controller.getPeerLanguage(10, true)).toBeUndefined();

    await controller.processMessage(10, MIN_TOTAL_PROCESSED_MESSAGES);
    expect(controller.getPeerLanguage(10, true)).toBe('es');
  });

  it('recalculates foreign language state and detaches peer listeners safely', async () => {
    const sources = createSources();
    const controller = createPeerLanguageController(sources);
    sources.messages.set(1, {message: 'hola'});
    await controller.processMessage(20, 1);
    controller.setLoaded(20);
    const listener = vi.fn();
    const unsubscribe = controller.subscribe(20, listener, true);

    sources.setSettings({translations: {doNotTranslate: ['es']}});
    expect(listener).toHaveBeenLastCalledWith(undefined);
    unsubscribe();
    unsubscribe();
    sources.setSettings({translations: {doNotTranslate: []}});
    expect(listener).toHaveBeenCalledOnce();
  });

  it('skips notifying when resolved language is unchanged and ignores unrelated settings', async() => {
    const sources = createSources();
    const controller = createPeerLanguageController(sources);
    const listener = vi.fn();
    controller.subscribe(30, listener, true);

    for(let mid = 1; mid <= MIN_TOTAL_PROCESSED_MESSAGES + 2; mid += 1) {
      sources.messages.set(mid, {message: `hola ${mid}`});
      await controller.processMessage(30, mid);
    }
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenLastCalledWith('es');

    sources.setSettings({theme: 'night', translations: {doNotTranslate: []}});
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
