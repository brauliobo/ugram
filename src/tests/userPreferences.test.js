import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {SETTINGS_INIT} from '@config/state';
import {joinDeepPath} from '@helpers/object/setDeepProperty';
import {
  USER_PREFERENCES_STORAGE_KEY,
  createUserPreferencesStore,
  userPreferences
} from '@lib/userPreferences';
import {createAppSettingsSource} from '@stores/appSettings';
import {THEME_HINT_KEY, readThemeHint, saveThemeHint} from '@helpers/themeHint';
import {applyInterfaceAppearanceFromHint, saveInterfaceAppearanceHint} from '@helpers/interfaceAppearance';
import {getTargetActionPrefs, saveTargetActionPrefs} from '@helpers/perTargetActionPrefs';
import AppStateManager from '@lib/appManagers/appStateManager';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';

function createMemoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => {
      data.set(key, String(value));
    },
    removeItem: (key) => {
      data.delete(key);
    },
    clear: () => {
      data.clear();
    },
    dump: () => Object.fromEntries(data.entries())
  };
}

function createEventTargetMock() {
  const listeners = new Map();
  return {
    addEventListener(type, listener) {
      let set = listeners.get(type);
      if(!set) {
        set = new Set();
        listeners.set(type, set);
      }
      set.add(listener);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
    dispatch(type, event) {
      listeners.get(type)?.forEach((listener) => listener(event));
    }
  };
}

describe('centralized userPreferences store', () => {
  beforeEach(() => {
    userPreferences.clear();
    localStorage.removeItem(THEME_HINT_KEY);
    localStorage.removeItem('ugram:perTargetActionPrefs:v1');
  });

  afterEach(() => {
    userPreferences.clear();
    localStorage.removeItem(THEME_HINT_KEY);
    localStorage.removeItem('ugram:perTargetActionPrefs:v1');
  });

  it('saves, restores across reloads, and maintains monotonic revisions', () => {
    const storage = createMemoryStorage();
    let clock = 1000;
    const firstSession = createUserPreferencesStore({storage, now: () => clock});

    const first = firstSession.setSetting(['showArchiveInChatList'], false);
    expect(first.rev).toBe(1);
    expect(first.value).toBe(false);

    clock = 1000; // same-ms rapid write still gets higher revision
    const second = firstSession.setSetting(['ugram', 'ux', 'preset'], 'swift');
    expect(second.rev).toBe(2);

    // Simulate cold reload with a brand new store instance over the same storage
    const reloadedSession = createUserPreferencesStore({storage, now: () => 2000});
    expect(reloadedSession.getSetting(['showArchiveInChatList'])?.value).toBe(false);
    expect(reloadedSession.getSetting(['ugram', 'ux', 'preset'])?.value).toBe('swift');

    const target = {
      showArchiveInChatList: true,
      ugram: {ux: {preset: 'classic', density: 'balanced'}}
    };
    const applied = reloadedSession.applySettingsToObject(target);
    expect(applied.appliedCount).toBe(2);
    expect(target.showArchiveInChatList).toBe(false);
    expect(target.ugram.ux.preset).toBe('swift');
    expect(target.ugram.ux.density).toBe('balanced');

    const third = reloadedSession.setSetting(['showArchiveInChatList'], true);
    expect(third.rev).toBe(3);
  });

  it('respects parent vs child precedence by monotonic revision and excludes passcode', () => {
    const storage = createMemoryStorage();
    const prefs = createUserPreferencesStore({storage});

    prefs.setSetting(['ugram', 'ux', 'preset'], 'classic');
    prefs.setSetting(['ugram', 'ux'], {preset: 'swift', density: 'compact'});
    expect(prefs.getEffectiveSetting(['ugram', 'ux', 'preset'])).toMatchObject({
      found: true,
      value: 'swift'
    });

    // Newer child write wins over older parent write
    prefs.setSetting(['ugram', 'ux', 'density'], 'comfortable');
    const target = {};
    prefs.applySettingsToObject(target);
    expect(target.ugram.ux).toEqual({preset: 'swift', density: 'comfortable'});

    // Sensitive passcode settings are never mirrored into localStorage
    expect(prefs.setSetting(['passcode', 'enabled'], true)).toBeNull();
    expect(prefs.getSetting(['passcode', 'enabled'])).toBeUndefined();
  });

  it('migrates legacy localStorage keys without losing saved user data', () => {
    const storage = createMemoryStorage();
    storage.setItem(THEME_HINT_KEY, JSON.stringify({
      isNight: true,
      backgroundColor: '#181818',
      surfaceColor: '#212121',
      interfaceScale: 115,
      defaultInterfaceScale: false,
      fontFamily: 'inter'
    }));
    storage.setItem('ugram:perTargetActionPrefs:v1', JSON.stringify({
      forward: {
        '-1001': {dropAuthor: true, dropCaptions: false, updatedAt: 500}
      }
    }));

    // Legacy themeHint migrates seamlessly into centralized envelope
    const hint = readThemeHint({storage});
    expect(hint).toMatchObject({
      isNight: true,
      interfaceScale: 115,
      defaultInterfaceScale: false,
      fontFamily: 'inter'
    });
    expect(storage.getItem(USER_PREFERENCES_STORAGE_KEY)).toContain('themeHint');

    // Legacy perTargetActionPrefs migrates seamlessly
    expect(getTargetActionPrefs('forward', -1001, {storage})).toEqual({
      dropAuthor: true,
      dropCaptions: false
    });
    saveTargetActionPrefs('forward', -2002, {dropAuthor: false, dropCaptions: true}, {storage});
    expect(getTargetActionPrefs('forward', -1001, {storage})).toEqual({
      dropAuthor: true,
      dropCaptions: false
    });
    expect(getTargetActionPrefs('forward', -2002, {storage})).toEqual({
      dropAuthor: false,
      dropCaptions: true
    });

    // Saving theme hint and appearance hint share one centralized namespace
    saveThemeHint({isNight: false});
    saveInterfaceAppearanceHint({defaultInterfaceScale: false, interfaceScale: 120, fontFamily: 'roboto'});
    const restored = applyInterfaceAppearanceFromHint({style: {fontSize: '', setProperty: vi.fn(), removeProperty: vi.fn()}});
    expect(restored).toEqual({
      defaultInterfaceScale: false,
      interfaceScale: 120,
      fontFamily: 'roboto'
    });
    expect(readThemeHint()?.isNight).toBe(false);
  });

  it('seeds existing non-default IndexedDB settings without locking in defaults', () => {
    const storage = createMemoryStorage();
    const prefs = createUserPreferencesStore({storage});

    const seeded = prefs.seedSettingsFromObject(
      {
        showArchiveInChatList: false,
        tabsInSidebar: false,
        showPeerIds: false
      },
      SETTINGS_INIT
    );
    expect(seeded).toBe(2);
    expect(prefs.getSetting(['showArchiveInChatList'])?.value).toBe(false);
    expect(prefs.getSetting(['showPeerIds'])?.value).toBe(false);
    // Default value (tabsInSidebar: false) is not spuriously persisted as an override
    expect(prefs.getSetting(['tabsInSidebar'])).toBeUndefined();
  });

  it('hydrates appSettings synchronously on cold start and blocks stale default/worker overwrites', () => {
    const storage = createMemoryStorage();
    const eventTargetA = createEventTargetMock();
    const eventTargetB = createEventTargetMock();
    const persistA = vi.fn();
    const persistB = vi.fn();

    const prefsA = createUserPreferencesStore({storage, eventTarget: eventTargetA});
    const sourceA = createAppSettingsSource(persistA, {userPreferences: prefsA});

    // User clicks Hide from Chat List in Tab A
    sourceA.set('showArchiveInChatList', false);
    expect(sourceA.get().showArchiveInChatList).toBe(false);
    expect(persistA).toHaveBeenCalledWith(joinDeepPath('settings', 'showArchiveInChatList'), false);

    // Cold-start reload in Tab B: showArchiveInChatList is ALREADY false before IDB/worker responds!
    const prefsB = createUserPreferencesStore({storage, eventTarget: eventTargetB});
    const sourceB = createAppSettingsSource(persistB, {userPreferences: prefsB});
    expect(sourceB.get().showArchiveInChatList).toBe(false);

    // Stale IndexedDB / loadAllStates snapshot arrives with default showArchiveInChatList: true
    sourceB.hydrateExternal({
      ...SETTINGS_INIT,
      showArchiveInChatList: true,
      theme: 'night'
    }, {repairWorker: true});
    expect(sourceB.get().showArchiveInChatList).toBe(false);
    expect(sourceB.get().theme).toBe('night');
    expect(persistB).toHaveBeenCalledWith(joinDeepPath('settings', 'showArchiveInChatList'), false);

    // Stale worker settings_updated broadcast (keyed AND full-object) cannot revert it to true
    sourceB.applyExternalUpdate(['showArchiveInChatList'], true);
    expect(sourceB.get().showArchiveInChatList).toBe(false);

    sourceB.applyExternalUpdate([], {...SETTINGS_INIT, showArchiveInChatList: true});
    expect(sourceB.get().showArchiveInChatList).toBe(false);

    // Legitimate change in Tab A (Show in Chat List) syncs via storage event AND worker broadcast
    sourceA.set('showArchiveInChatList', true);
    eventTargetB.dispatch('storage', {key: USER_PREFERENCES_STORAGE_KEY});
    expect(sourceB.get().showArchiveInChatList).toBe(true);

    sourceB.applyExternalUpdate(['showArchiveInChatList'], true);
    expect(sourceB.get().showArchiveInChatList).toBe(true);

    sourceA.dispose();
    sourceB.dispose();
  });

  it('preserves AppStateManager.setByKey overrides when a stale settings snapshot is pushed later', () => {
    const portSpy = vi.spyOn(MTProtoMessagePort, 'getInstance').mockReturnValue({invokeVoid: vi.fn()});
    try {
      const stateManager = new AppStateManager(1);
      stateManager.setKeyValueToStorage = vi.fn().mockResolvedValue(undefined);

      stateManager.setByKey(joinDeepPath('settings', 'showArchiveInChatList'), false);
      expect(stateManager.state.settings.showArchiveInChatList).toBe(false);

      // Stale initial state payload arrives later with showArchiveInChatList: true
      stateManager.pushToState('settings', {showArchiveInChatList: true, theme: 'night'});
      expect(stateManager.state.settings.showArchiveInChatList).toBe(false);
      expect(stateManager.state.settings.theme).toBe('night');
    } finally {
      portSpy.mockRestore();
    }
  });
});
