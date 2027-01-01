import {readFileSync} from 'node:fs';

vi.mock('@lib/peerTranslationSources', () => ({createPeerTranslationSources: vi.fn()}));
vi.mock('@stores/peerLanguage', () => ({
  getPeerLanguage: vi.fn(),
  subscribePeerLanguage: vi.fn()
}));

import {createPeerTranslationController} from '@hooks/usePeerTranslation';

function createSources() {
  let fullPeer = {_: 'userFull', pFlags: {}};
  let language = {normalizedLanguageCode: 'en'};
  let peerLanguage = 'es';
  let premium = true;
  let settings = {
    translations: {
      doNotTranslate: [],
      enabled: true,
      enabledPeers: {10: true},
      peers: {}
    }
  };
  const listeners = new Map();
  const subscribe = (name, listener) => {
    const values = listeners.get(name) || new Set();
    values.add(listener);
    listeners.set(name, values);
    return () => values.delete(listener);
  };
  const sources = {
    emit(name, value) {
      listeners.get(name)?.forEach((listener) => listener(value));
    },
    getAvailability: () => ({autoTranslate: true, manualTranslate: true}),
    getFreeze: () => undefined,
    getFullPeer: () => fullPeer,
    getLanguageSnapshot: () => language,
    getPeer: () => ({_: 'user', pFlags: {}}),
    getPeerLanguage: () => peerLanguage,
    getPremium: () => premium,
    getSettings: () => settings,
    setFullPeer(value) {
      fullPeer = value;
    },
    setLanguage(value) {
      language = value;
    },
    setPeerLanguage(value) {
      peerLanguage = value;
    },
    setPremium(value) {
      premium = value;
    },
    setSetting: vi.fn((path, value) => {
      const [section, key, peerId] = path;
      settings = {
        ...settings,
        [section]: {
          ...settings[section],
          [key]: peerId === undefined ? value : {...settings[section][key], [peerId]: value}
        }
      };
    }),
    subscribeSessionConfig: (listener) => subscribe('sessionConfig', listener),
    subscribeFullPeer: (_peerId, listener) => subscribe('fullPeer', listener),
    subscribeLanguage: (listener) => subscribe('language', listener),
    subscribePeer: (listener) => subscribe('peer', listener),
    subscribePeerLanguage: (listener) => subscribe('peerLanguage', listener),
    subscribePremium: (listener) => subscribe('premium', listener),
    subscribeSettings: (listener) => subscribe('settings', listener)
  };
  return sources;
}

describe('peer translation controller', () => {
  it('derives translation state and preserves settings mutations', () => {
    const sources = createSources();
    const controller = createPeerTranslationController(10, sources);
    expect(controller.getSnapshot()).toEqual({
      peerLanguage: 'es',
      language: 'en',
      enabled: true,
      shouldShow: true,
      canTranslate: true,
      canTranslateManually: true
    });

    controller.setLanguage('de');
    controller.toggle(false);
    expect(sources.setSetting).toHaveBeenNthCalledWith(1, ['translations', 'peers', 10], 'de');
    expect(sources.setSetting).toHaveBeenNthCalledWith(2, ['translations', 'enabledPeers', 10], undefined);
  });

  it('publishes source updates in order and releases every subscription', () => {
    const sources = createSources();
    sources.onIdle = vi.fn();
    const controller = createPeerTranslationController(10, sources);
    const listener = vi.fn();
    const unsubscribe = controller.subscribe(listener);

    sources.setPeerLanguage('fr');
    sources.emit('peerLanguage');
    sources.setLanguage({normalizedLanguageCode: 'pt'});
    sources.emit('language');
    expect(listener).toHaveBeenNthCalledWith(1, expect.objectContaining({peerLanguage: 'fr'}));
    expect(listener).toHaveBeenNthCalledWith(2, expect.objectContaining({language: 'pt'}));

    unsubscribe();
    unsubscribe();
    sources.setPremium(false);
    sources.emit('premium');
    expect(listener).toHaveBeenCalledTimes(2);
    expect(sources.onIdle).toHaveBeenCalledOnce();
  });

  it('uses the canonical full-peer store without duplicate cache or manager ownership', () => {
    const source = readFileSync('src/lib/peerTranslationSources.js', 'utf8');

    expect(source).toMatch(/from '@stores\/fullPeers'/);
    expect(source).toContain('getCachedFullPeer');
    expect(source).toContain('getFullPeerAccessor');
    expect(source).not.toMatch(/fullPeerPromises|const fullPeers|appProfileManager|getProfileByPeerId|PEER_FULL_TTL/);
  });

  it('uses cached full-peer flags without blocking the read path', () => {
    const sources = createSources();
    sources.setFullPeer({_: 'userFull', pFlags: {translations_disabled: true}});
    const controller = createPeerTranslationController(10, sources);
    expect(controller.shouldShow()).toBe(false);
    expect(controller.enabled()).toBe(false);
  });
});
