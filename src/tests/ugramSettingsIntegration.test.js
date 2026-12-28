import {afterEach, describe, expect, it, vi} from 'vitest';
import {nextTick} from 'vue';
import {SETTINGS_INIT} from '@config/state';

vi.mock('vue', () => import('vue/dist/vue.runtime-with-vapor.esm-browser.js'));
vi.mock('@components/toast', () => ({toastNew: vi.fn()}));
vi.mock('@components/vueTabs/ChatThemesPicker.vue', () => ({
  default: {
    __vapor: true,
    name: 'ChatThemesPickerStub',
    props: ['selectedId', 'baseTheme', 'recenterOnBaseChange'],
    setup() {
      const el = document.createElement('div');
      el.className = 'chat-themes-picker-stub';
      return el;
    }
  }
}));
vi.mock('@lib/chatBackgroundStore', () => ({
  default: {
    preloadWallPapers: vi.fn(async() => {})
  }
}));
vi.mock('@helpers/themeController', () => ({
  default: {
    getTheme: () => ({id: '', name: 'day'}),
    getBaseThemeForName: () => 'baseThemeDay',
    getResolvedThemeName: () => 'day',
    applyAccentPreset: vi.fn(async() => {}),
    resetActiveTheme: vi.fn(async() => {}),
    applyNewTheme: vi.fn(async() => {})
  }
}));

import {mountVueRegion, VueRegionMode} from '@/vue';
import PrivacyAndSecurityTab from '@components/vueTabs/PrivacyAndSecurityTab.vue';
import GeneralSettingsTab from '@components/vueTabs/GeneralSettingsTab.vue';

const mounted = [];

function createSettingsAdapter() {
  const settings = structuredClone(SETTINGS_INIT);
  const listeners = new Set();
  const notify = () => listeners.forEach((listener) => listener({settings: structuredClone(settings)}));
  return {
    getSnapshot: () => structuredClone(settings),
    async set(key, value) {
      settings[key] = structuredClone(value);
      notify();
    },
    async setPath(path, value) {
      let target = settings;
      for(const key of path.slice(0, -1)) {
        target = target[key];
      }
      target[path.at(-1)] = structuredClone(value);
      notify();
    },
    subscribe(listener, lifecycle) {
      listeners.add(listener);
      lifecycle.onDispose(() => listeners.delete(listener));
      return () => listeners.delete(listener);
    }
  };
}

function createI18nAdapter() {
  return {
    getSnapshot: () => ({isRTL: false, languageCode: 'en'}),
    subscribe: () => () => {},
    t: (key) => key
  };
}

function createPrivacyManagers() {
  return {
    appUsersManager: {getBlocked: vi.fn(async() => ({count: 0, peerIds: []}))},
    appSeamlessLoginManager: {getWebAuthorizations: vi.fn(async() => [])},
    passwordManager: {getState: vi.fn(async() => ({_: 'account.password', pFlags: {}}))},
    appStateManager: {getState: vi.fn(async() => ({settings: {passcode: {enabled: false}}}))},
    appPrivacyManager: {
      getContentSettings: vi.fn(async() => ({_: 'account.contentSettings', pFlags: {}})),
      getDefaultAutoDeletePeriod: vi.fn(async() => 0),
      getPrivacy: vi.fn(async() => []),
      setContentSettings: vi.fn(async() => {}),
      setGlobalPrivacySettings: vi.fn(async(v) => v)
    },
    appAccountManager: {
      getPasskeys: vi.fn(async() => ({passkeys: []}))
    },
    appPaymentsManager: {clearSavedInfo: vi.fn(async() => true)},
    appDraftsManager: {clearAllDrafts: vi.fn(async() => {})}
  };
}

function mount(component, props) {
  const target = document.createElement('div');
  document.body.append(target);
  const handle = mountVueRegion({component, mode: VueRegionMode.PURE_VAPOR, props, target});
  mounted.push({handle, target});
  return target;
}

afterEach(() => {
  mounted.splice(0).forEach(({handle, target}) => {
    handle.unmount();
    target.remove();
  });
  vi.restoreAllMocks();
});

describe('Ugram settings moved into native settings tabs', () => {
  it('exposes Ghost Mode, Streamer Mode, and Shadow Hide add/toggle/delete in PrivacyAndSecurityTab', async() => {
    const settingsAdapter = createSettingsAdapter();
    const container = document.createElement('div');
    const target = mount(PrivacyAndSecurityTab, {
      tab: {container},
      payload: {
        appConfig: {},
        globalPrivacy: {_: 'globalPrivacySettings', pFlags: {}},
        webAuthorizations: []
      },
      managers: createPrivacyManagers(),
      navigation: {},
      actions: {},
      premium: false,
      settingsAdapter,
      i18nAdapter: createI18nAdapter()
    });
    await nextTick();

    for(const [testId, key] of [
      ['ugram-ghost-hide-read-receipts', 'hideReadReceipts'],
      ['ugram-ghost-hide-typing', 'hideTyping'],
      ['ugram-ghost-hide-online', 'hideOnline'],
      ['ugram-ghost-hide-stories', 'hideStories']
    ]) {
      const input = target.querySelector(`[data-testid="${testId}"]`);
      expect(input, testId).not.toBeNull();
      input.click();
      await nextTick();
      expect(settingsAdapter.getSnapshot().ugram.ghostMode[key]).toBe(true);
    }

    const streamerInput = target.querySelector('[data-testid="ugram-appearance-streamer-mode"]');
    expect(streamerInput).not.toBeNull();
    streamerInput.click();
    await nextTick();
    expect(settingsAdapter.getSnapshot().ugram.appearance.streamerMode).toBe(true);

    const filtersEnabled = target.querySelector('[data-testid="ugram-filters-enabled"]');
    filtersEnabled.click();
    await nextTick();
    expect(settingsAdapter.getSnapshot().ugram.filters.enabled).toBe(true);

    const ruleInput = target.querySelector('[data-testid="ugram-filter-rule-input"]');
    ruleInput.value = 'promo|spam';
    ruleInput.dispatchEvent(new Event('input', {bubbles: true}));
    await nextTick();

    target.querySelector('[data-testid="ugram-filter-add"]').click();
    await nextTick();

    const addedRules = settingsAdapter.getSnapshot().ugram.filters.rules;
    expect(addedRules).toHaveLength(1);
    const ruleId = addedRules[0].id;
    expect(addedRules[0].pattern).toBe('promo|spam');
    expect(addedRules[0].enabled).toBe(true);

    const ruleToggle = target.querySelector(`[data-testid="ugram-filter-rule-toggle-${ruleId}"]`);
    expect(ruleToggle).not.toBeNull();
    ruleToggle.click();
    await nextTick();
    expect(settingsAdapter.getSnapshot().ugram.filters.rules[0].enabled).toBe(false);

    const ruleDelete = target.querySelector(`[data-testid="ugram-filter-rule-delete-${ruleId}"]`);
    expect(ruleDelete).not.toBeNull();
    ruleDelete.click();
    await nextTick();
    expect(settingsAdapter.getSnapshot().ugram.filters.rules).toHaveLength(0);
  });

  it('exposes Message Tools, Local visual extras, and UX controls in GeneralSettingsTab', async() => {
    const settingsAdapter = createSettingsAdapter();
    const target = mount(GeneralSettingsTab, {
      tab: {},
      openChatBackground: vi.fn(),
      openPowerSaving: vi.fn(),
      settingsAdapter,
      i18nAdapter: createI18nAdapter()
    });
    await nextTick();

    const hideSender = target.querySelector('[data-testid="ugram-forward-hide-sender"] input');
    expect(hideSender).not.toBeNull();
    hideSender.click();
    await nextTick();
    expect(settingsAdapter.getSnapshot().ugram.messageTools.forwardMode).toBe('hideSender');

    const localTranslation = target.querySelector('[data-testid="ugram-translation-local"] input');
    expect(localTranslation).not.toBeNull();
    localTranslation.click();
    await nextTick();
    expect(settingsAdapter.getSnapshot().ugram.messageTools.translationProvider).toBe('local');

    const localExtras = target.querySelector('[data-testid="ugram-appearance-local-extras"]');
    expect(localExtras).not.toBeNull();
    localExtras.click();
    await nextTick();
    expect(settingsAdapter.getSnapshot().ugram.appearance.localVisualExtras).toBe(true);

    const presetTdesktop = target.querySelector('[data-testid="ugram-ux-preset-tdesktop"] input');
    expect(presetTdesktop).not.toBeNull();
    presetTdesktop.click();
    await nextTick();
    expect(settingsAdapter.getSnapshot().ugram.ux.preset).toBe('tdesktop');

    const densityCompact = target.querySelector('[data-testid="ugram-ux-density-compact"] input');
    expect(densityCompact).not.toBeNull();
    densityCompact.click();
    await nextTick();
    expect(settingsAdapter.getSnapshot().ugram.ux.density).toBe('compact');

    const motionReduced = target.querySelector('[data-testid="ugram-ux-motion-reduced"] input');
    expect(motionReduced).not.toBeNull();
    motionReduced.click();
    await nextTick();
    expect(settingsAdapter.getSnapshot().ugram.ux.motion).toBe('reduced');
  });
});
