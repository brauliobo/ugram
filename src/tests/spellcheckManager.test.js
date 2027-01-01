import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {nextTick} from 'vue';

vi.hoisted(() => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({
    matches: false,
    media: '',
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {}
  })));
  vi.stubGlobal('Worker', class Worker {
    addEventListener() {}
    removeEventListener() {}
    postMessage() {}
    terminate() {}
  });
  vi.stubGlobal('SharedWorker', class SharedWorker {
    constructor() {
      this.port = {
        addEventListener() {},
        removeEventListener() {},
        postMessage() {},
        start() {}
      };
    }
    addEventListener() {}
  });
  vi.stubGlobal('ResizeObserver', class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
});

vi.mock('@backend', async(importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    default: new Proxy(actual.default, {
      get(target, prop, receiver) {
        if(prop === 'settings') {
          const settings = Reflect.get(target, prop, receiver);
          return new Proxy(settings, {
            get(sTarget, sProp, sReceiver) {
              if(sProp === 'getLanguages') {
                return vi.fn(async() => []);
              }
              return Reflect.get(sTarget, sProp, sReceiver);
            }
          });
        }
        return Reflect.get(target, prop, receiver);
      }
    })
  };
});

vi.mock('@lib/langPack', () => {
  const I18n = {
    format: (key, _plain, args) => (args?.length ? `${key}:${args.join(',')}` : key),
    getIsRTL: () => false,
    getSnapshot: () => ({isRTL: false, languageCode: 'en', normalizedLanguageCode: 'en', appliedLanguageCode: 'en'}),
    subscribe: () => () => {},
    getLangPackAndApply: vi.fn(async() => {})
  };
  return {default: I18n, I18n, join: (arr) => arr.join(', ')};
});

vi.mock('@components/chat/translation', () => ({
  pickLanguage: vi.fn(async() => [])
}));

vi.mock('@components/popups/premium', () => ({
  default: {show: vi.fn()}
}));

vi.mock('@/vue/adapters', async(importOriginal) => {
  const actual = await importOriginal();
  const snapshot = {
    translations: {
      showInMenu: false,
      enabled: false,
      doNotTranslate: []
    }
  };
  return {
    ...actual,
    createAppSettingsAdapter: () => ({
      getSnapshot: () => snapshot,
      subscribe: () => () => {},
      setPath: vi.fn()
    }),
    createI18nAdapter: () => ({
      getSnapshot: () => ({isRTL: false, languageCode: 'en', normalizedLanguageCode: 'en', appliedLanguageCode: 'en'}),
      subscribe: () => () => {},
      t: (key) => key
    }),
    subscribeToRootScopeEvent: () => () => {}
  };
});

import {
  SpellcheckController,
  applyDomSpellcheck,
  createRendererSpellcheckManager,
  filterAndSortSpellcheckLanguages,
  getElectronSpellcheckBridge,
  rendererSpellcheckManager
} from '@/ugram/spellcheck/rendererSpellcheck';
import {createUserPreferencesStore} from '@lib/userPreferences';
import userPreferences from '@lib/userPreferences';
import {mountVueRegion, VueRegionMode} from '@/vue';
import LanguageSettingsTab from '@components/vueTabs/LanguageSettingsTab.vue';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key)
  };
}

describe('AppSpellcheckManager & LanguageSettingsTab spellcheck UI', () => {
  let prevElectronHelpers;

  beforeEach(() => {
    rendererSpellcheckManager.setPrefs(userPreferences);
    prevElectronHelpers = window.electronHelpers;
    delete window.electronHelpers;
    userPreferences.clear();
    document.body.replaceChildren();
    document.documentElement.removeAttribute('spellcheck');
    delete document.documentElement.dataset.spellcheck;
  });

  afterEach(() => {
    rendererSpellcheckManager.setPrefs(null);
    if(prevElectronHelpers === undefined) {
      delete window.electronHelpers;
    } else {
      window.electronHelpers = prevElectronHelpers;
    }
    userPreferences.clear();
    document.body.replaceChildren();
  });

  it('persists enabled + selected languages in userPreferences and applies browser DOM spellcheck fallback in web mode', async() => {
    const storage = createMemoryStorage();
    const prefs = createUserPreferencesStore({storage});
    const composer = document.createElement('div');
    composer.className = 'input-message-input';
    composer.setAttribute('contenteditable', 'true');
    document.body.append(composer);

    const manager = new SpellcheckController({
      prefs,
      getBridge: () => null,
      getDocument: () => document,
      getNavigator: () => ({languages: ['en-US', 'fr-FR']}),
      rootScope: {dispatchEvent: vi.fn()}
    });

    const expectedBrowserSupported = 'spellcheck' in document.createElement('textarea');
    expect(manager.getStatus()).toEqual({
      backend: 'browser',
      reason: expectedBrowserSupported ? undefined : 'BROWSER_SPELLCHECK_UNAVAILABLE',
      supported: expectedBrowserSupported
    });
    expect(new SpellcheckController({
      prefs,
      getBridge: () => null,
      getDocument: () => ({createElement: () => ({spellcheck: true})})
    }).getStatus()).toEqual({
      backend: 'browser',
      reason: undefined,
      supported: true
    });
    expect(manager.isEnabled()).toBe(true);
    await expect(manager.getAvailableLanguages()).resolves.toEqual([]);
    await expect(manager.getLanguages()).resolves.toEqual(['en-US', 'fr-FR']);

    // Disable spellcheck -> updates DOM attributes and persists across instances
    await expect(manager.setEnabled(false)).resolves.toBe(false);
    expect(manager.isEnabled()).toBe(false);
    expect(document.documentElement.getAttribute('spellcheck')).toBe('false');
    expect(document.documentElement.dataset.spellcheck).toBe('false');
    expect(composer.getAttribute('spellcheck')).toBe('false');

    // Persist selected languages
    await expect(manager.setLanguages(['pt-BR', 'en-US', 'pt-br'])).resolves.toEqual(['pt-BR', 'en-US']);

    const reloaded = new SpellcheckController({
      prefs: createUserPreferencesStore({storage}),
      getBridge: () => null,
      getDocument: () => document
    });
    expect(reloaded.isEnabled()).toBe(false);
    await expect(reloaded.getLanguages()).resolves.toEqual(['pt-BR', 'en-US']);

    // Re-enabling restores DOM spellcheck="true"
    await reloaded.setEnabled(true);
    expect(document.documentElement.getAttribute('spellcheck')).toBe('true');
    expect(composer.getAttribute('spellcheck')).toBe('true');
  });

  it('uses Electron native spellcheck IPC when available and rejects DOM-clobbered electronHelpers', async() => {
    // DOM clobbering element with id="electronHelpers" must not be treated as a bridge
    const fakeEl = document.createElement('div');
    fakeEl.id = 'electronHelpers';
    expect(getElectronSpellcheckBridge({electronHelpers: fakeEl})).toBeNull();

    let nativeState = {
      enabled: true,
      languages: ['en-US'],
      availableLanguages: ['de-DE', 'en-US', 'es-ES', 'pt-BR']
    };
    const bridge = {
      getState: vi.fn(async() => ({...nativeState})),
      getAvailableLanguages: vi.fn(async() => [...nativeState.availableLanguages]),
      getLanguages: vi.fn(async() => [...nativeState.languages]),
      setEnabled: vi.fn(async(enabled) => {
        nativeState = {...nativeState, enabled: Boolean(enabled)};
        return {...nativeState};
      }),
      setLanguages: vi.fn(async(langs) => {
        nativeState = {...nativeState, languages: [...langs]};
        return {...nativeState};
      }),
      addWord: vi.fn(async() => true)
    };
    window.electronHelpers = {openExternal: vi.fn(), spellcheck: bridge};

    expect(getElectronSpellcheckBridge()).toBe(bridge);

    const prefs = createUserPreferencesStore({storage: createMemoryStorage()});
    const manager = createRendererSpellcheckManager({prefs});

    expect(manager.getStatus()).toEqual({
      backend: 'electron',
      reason: undefined,
      supported: true
    });

    const synced = await manager.sync();
    expect(synced).toEqual({
      backend: 'electron',
      enabled: true,
      languages: ['en-US'],
      availableLanguages: ['de-DE', 'en-US', 'es-ES', 'pt-BR']
    });

    await expect(manager.getAvailableLanguages()).resolves.toEqual(['de-DE', 'en-US', 'es-ES', 'pt-BR']);
    await expect(manager.setLanguages(['pt-BR', 'es-ES'])).resolves.toEqual(['pt-BR', 'es-ES']);
    expect(bridge.setLanguages).toHaveBeenCalledWith(['pt-BR', 'es-ES']);

    await expect(manager.setEnabled(false)).resolves.toBe(false);
    expect(bridge.setEnabled).toHaveBeenCalledWith(false);
    expect(document.documentElement.getAttribute('spellcheck')).toBe('false');

    await expect(manager.addWord('Ugram')).resolves.toBe(true);
    expect(bridge.addWord).toHaveBeenCalledWith('Ugram');
  });

  it('filters spellcheck dictionaries cleanly and sorts enabled languages first', () => {
    const sorted = filterAndSortSpellcheckLanguages(
      ['de-DE', 'pt-BR', 'en-US', 'es-ES'],
      ['pt-BR', 'es-ES'],
      '',
      'en'
    );
    expect(sorted.map((item) => item.code).slice(0, 2)).toEqual(['pt-BR', 'es-ES']);
    expect(sorted.slice(0, 2).every((item) => item.enabled)).toBe(true);
    expect(sorted.slice(2).every((item) => !item.enabled)).toBe(true);

    const filteredByCode = filterAndSortSpellcheckLanguages(
      ['de-DE', 'pt-BR', 'en-US', 'es-ES'],
      ['pt-BR'],
      'pt-br',
      'en'
    );
    expect(filteredByCode.map((item) => item.code)).toEqual(['pt-BR']);

    const filteredByName = filterAndSortSpellcheckLanguages(
      ['de-DE', 'pt-BR', 'en-US', 'es-ES'],
      [],
      'spanish',
      'en'
    );
    expect(filteredByName.map((item) => item.code)).toEqual(['es-ES']);
  });

  it('mounts LanguageSettingsTab in Pure Vapor with spellcheck toggle and Electron dictionary checkboxes', async() => {
    let nativeState = {
      enabled: true,
      languages: ['pt-BR'],
      availableLanguages: ['de-DE', 'en-US', 'pt-BR']
    };
    const bridge = {
      getState: vi.fn(async() => ({...nativeState})),
      getAvailableLanguages: vi.fn(async() => [...nativeState.availableLanguages]),
      getLanguages: vi.fn(async() => [...nativeState.languages]),
      setEnabled: vi.fn(async(enabled) => {
        nativeState = {...nativeState, enabled: Boolean(enabled)};
        return {...nativeState};
      }),
      setLanguages: vi.fn(async(langs) => {
        nativeState = {...nativeState, languages: [...langs]};
        return {...nativeState};
      })
    };
    window.electronHelpers = {openExternal: vi.fn(), spellcheck: bridge};

    const composer = document.createElement('div');
    composer.className = 'input-message-input';
    const host = document.createElement('div');
    document.body.append(composer, host);

    const handle = mountVueRegion({
      component: LanguageSettingsTab,
      target: host,
      mode: VueRegionMode.PURE_VAPOR
    });

    await new Promise((resolve) => setTimeout(resolve, 20));
    await nextTick();

    const section = host.querySelector('[data-testid="language-spellcheck-settings"]');
    expect(section).not.toBeNull();

    const toggle = host.querySelector('[data-testid="language-spellcheck-enabled"]');
    expect(toggle).not.toBeNull();
    expect(toggle.checked).toBe(true);

    // Enabled dictionary ('pt-BR') appears first in the list
    const dictRows = [...host.querySelectorAll('[data-testid="language-spellcheck-languages"] > label')];
    expect(dictRows.map((el) => el.getAttribute('data-testid'))).toEqual([
      'spellcheck-language-pt-BR',
      'spellcheck-language-en-US',
      'spellcheck-language-de-DE'
    ]);

    // Toggle 'en-US' dictionary on -> invokes Electron setLanguages
    const enCheckbox = host.querySelector('[data-testid="spellcheck-language-en-US"] input[type="checkbox"]');
    expect(enCheckbox.checked).toBe(false);
    enCheckbox.checked = true;
    enCheckbox.dispatchEvent(new Event('change', {bubbles: true}));
    await new Promise((resolve) => setTimeout(resolve, 10));
    await nextTick();
    expect(bridge.setLanguages).toHaveBeenCalledWith(['pt-BR', 'en-US']);

    // Filter dictionary list via search input
    const searchInput = host.querySelector('[data-testid="language-spellcheck-search"]');
    expect(searchInput).not.toBeNull();
    searchInput.value = 'de-DE';
    searchInput.dispatchEvent(new Event('input', {bubbles: true}));
    await nextTick();
    const filteredRows = [...host.querySelectorAll('[data-testid="language-spellcheck-languages"] > label')];
    expect(filteredRows.map((el) => el.getAttribute('data-testid'))).toEqual(['spellcheck-language-de-DE']);

    // Toggle master spellchecker off -> updates DOM + Electron IPC
    toggle.checked = false;
    toggle.dispatchEvent(new Event('change', {bubbles: true}));
    await new Promise((resolve) => setTimeout(resolve, 10));
    await nextTick();
    expect(bridge.setEnabled).toHaveBeenCalledWith(false);
    expect(document.documentElement.getAttribute('spellcheck')).toBe('false');
    expect(composer.getAttribute('spellcheck')).toBe('false');

    handle.unmount();
    // Reset singleton state cleanly
    await rendererSpellcheckManager.setEnabled(true);
    applyDomSpellcheck(true, document);
  });

  it('hides dictionary checkboxes in web mode while keeping the master spellcheck toggle functional', async() => {
    delete window.electronHelpers;
    const host = document.createElement('div');
    document.body.append(host);

    const handle = mountVueRegion({
      component: LanguageSettingsTab,
      target: host,
      mode: VueRegionMode.PURE_VAPOR
    });

    await new Promise((resolve) => setTimeout(resolve, 20));
    await nextTick();

    const toggle = host.querySelector('[data-testid="language-spellcheck-enabled"]');
    expect(toggle).not.toBeNull();
    expect(host.querySelector('[data-testid="language-spellcheck-dictionaries"]')).toBeNull();

    toggle.checked = false;
    toggle.dispatchEvent(new Event('change', {bubbles: true}));
    await new Promise((resolve) => setTimeout(resolve, 10));
    await nextTick();
    expect(document.documentElement.getAttribute('spellcheck')).toBe('false');

    handle.unmount();
    await rendererSpellcheckManager.setEnabled(true);
    applyDomSpellcheck(true, document);
  });
});
