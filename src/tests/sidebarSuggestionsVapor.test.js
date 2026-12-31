import {existsSync, readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {nextTick} from 'vue';
import {afterEach, describe, expect, it, vi} from 'vitest';

vi.hoisted(() => {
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
});

vi.mock('@lib/langPack', () => {
  const I18n = {
    format: (key, _plain, args) => args?.length ? `${key}:${args.join(',')}` : key,
    getSnapshot: () => ({}),
    subscribe: () => () => {}
  };
  const i18n = (key, args = []) => {
    const span = document.createElement('span');
    span.className = 'i18n';
    span.textContent = args.length ? `${key}:${args.join(',')}` : key;
    return span;
  };
  const i18n_ = ({key}) => {
    const span = document.createElement('span');
    span.className = 'i18n-rich';
    span.innerHTML = `${key} <b>3</b>`;
    return span;
  };
  return {default: I18n, I18n, i18n, i18n_};
});

vi.mock('@components/ripple', () => ({
  default: vi.fn(() => ({dispose: vi.fn()}))
}));
vi.mock('@components/popups/frozen', () => ({default: vi.fn()}));
vi.mock('@components/popups/passkey', () => ({default: vi.fn()}));
vi.mock('@components/sidebarLeft/birthdaySuggestions', () => ({default: vi.fn()}));
vi.mock('@components/sidebarLeft/PendingSuggestionHost.vue', () => ({default: {}}));
vi.mock('@components/toast', () => ({toastNew: vi.fn()}));
vi.mock('@lib/uiNotificationsManager', () => ({
  default: {onPushConditionsChange: vi.fn()}
}));

import {mountVueRegion, VueRegionMode} from '@/vue';
import SidebarSuggestionBanner from '@/vue/sidebar/SidebarSuggestionBanner.vue';
import AccountsLimitPopupContent from '@components/sidebarLeft/accountsLimitPopupContent';
import createFrozenSuggestion from '@components/sidebarLeft/frozenSuggestion';
import createNotificationsSuggestion from '@components/sidebarLeft/notificationsSuggestion';
import createPasskeySetupSuggestion from '@components/sidebarLeft/passkeySetupSuggestion';
import PendingSuggestion from '@components/sidebarLeft/PendingSuggestion.vue';
import {MAX_ACCOUNTS_FREE, MAX_ACCOUNTS_PREMIUM} from '@lib/accounts/constants';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createSource(initial) {
  let snapshot = initial;
  const listeners = new Set();
  return {
    getSnapshot: () => snapshot,
    listenerCount: () => listeners.size,
    set(next) {
      snapshot = next;
      listeners.forEach((listener) => listener(snapshot));
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
}

const cleanups = [];

afterEach(() => {
  cleanups.splice(0).forEach((fn) => fn());
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('Sidebar Left suggestions & accounts limit Pure Vapor migration', () => {
  it('removes legacy JSX files and keeps all SFCs on Pure Vapor + Pug without hardcoded hex colors', () => {
    const root = process.cwd();
    const deletedJsx = [
      'src/components/sidebarLeft/frozenSuggestion.jsx',
      'src/components/sidebarLeft/notificationsSuggestion.jsx',
      'src/components/sidebarLeft/passkeySetupSuggestion.jsx',
      'src/components/sidebarLeft/pendingSuggestion.jsx',
      'src/components/sidebarLeft/pendingSuggestionItem.jsx',
      'src/components/sidebarLeft/accountsLimitPopupContent.jsx'
    ];
    deletedJsx.forEach((file) => {
      expect(existsSync(resolve(root, file))).toBe(false);
    });

    const sfcs = [
      'src/vue/sidebar/SidebarSuggestionBanner.vue',
      'src/components/sidebarLeft/PendingSuggestion.vue',
      'src/components/sidebarLeft/FrozenSuggestion.vue',
      'src/components/sidebarLeft/NotificationsSuggestion.vue',
      'src/components/sidebarLeft/PasskeySetupSuggestion.vue',
      'src/components/sidebarLeft/AccountsLimitPopupContent.vue'
    ];
    sfcs.forEach((file) => {
      const source = readFileSync(resolve(root, file), 'utf8');
      expect(source).toContain('<script setup>');
      expect(source).toContain('<template lang="pug">');
      expect(source).not.toMatch(/from ['"]solid-js|createApp|createVaporApp|vaporInteropPlugin/);
      expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    });

    const adapters = [
      'src/components/sidebarLeft/pendingSuggestion.js',
      'src/components/sidebarLeft/frozenSuggestion.js',
      'src/components/sidebarLeft/notificationsSuggestion.js',
      'src/components/sidebarLeft/passkeySetupSuggestion.js',
      'src/components/sidebarLeft/accountsLimitPopupContent.js'
    ];
    adapters.forEach((file) => {
      const source = readFileSync(resolve(root, file), 'utf8');
      expect(source).not.toMatch(/from ['"]solid-js|createApp|createVaporApp|vaporInteropPlugin/);
    });
  });

  it('renders SidebarSuggestionBanner expanded/collapsed and stops close propagation', async() => {
    const target = document.createElement('div');
    document.body.append(target);
    const onActivate = vi.fn();
    const onClose = vi.fn();

    const mount = mountVueRegion({
      component: SidebarSuggestionBanner,
      mode: VueRegionMode.PURE_VAPOR,
      props: {
        closable: true,
        closeLabel: 'Close',
        collapsed: false,
        danger: true,
        emoji: '🚫',
        onActivate,
        onClose,
        subtitle: 'Sub',
        title: 'Title'
      },
      target
    });
    cleanups.push(() => mount.unmount());
    await nextTick();

    const row = target.querySelector('[data-testid="pending-suggestion"]');
    expect(row).toBeTruthy();
    expect(row.textContent).toContain('Title');
    expect(row.textContent).toContain('Sub');
    expect(row.classList.contains('hover-danger-effect')).toBe(true);

    row.click();
    expect(onActivate).toHaveBeenCalledTimes(1);

    const closeBtn = target.querySelector('button.btn-icon');
    expect(closeBtn).toBeTruthy();
    closeBtn.click();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onActivate).toHaveBeenCalledTimes(1);
  });

  it('mounts FrozenSuggestion via createFrozenSuggestion and reacts to sidebar collapse', async() => {
    const appStateSource = createSource({appConfig: {freeze_since_date: 123}});
    const foldersSidebarSource = createSource({isSidebarCollapsed: false});
    const onActivate = vi.fn();

    const suggestion = createFrozenSuggestion({
      appStateSource,
      foldersSidebarSource,
      onActivate
    });

    expect(suggestion.available()).toBe(true);
    const host = suggestion.component();
    document.body.append(host);
    cleanups.push(() => host.unmount());
    await nextTick();

    const row = host.querySelector('[data-testid="frozen-suggestion"]');
    expect(row).toBeTruthy();
    expect(row.textContent).toContain('Suggestion.Frozen.Title:🚫');
    expect(host.querySelector('button.btn-icon')).toBeNull();

    row.click();
    expect(onActivate).toHaveBeenCalledTimes(1);

    foldersSidebarSource.set({isSidebarCollapsed: true});
    await nextTick();
    expect(host.querySelector('[data-testid="frozen-suggestion-collapsed"]')).toBeTruthy();

    host.unmount();
    expect(foldersSidebarSource.listenerCount()).toBe(0);
  });

  it('mounts NotificationsSuggestion, handles permission grant and dismiss', async() => {
    const foldersSidebarSource = createSource({isSidebarCollapsed: false});
    const setAppSettings = vi.fn(async() => {});
    const onDismiss = vi.fn();
    const onEnable = vi.fn();
    vi.stubGlobal('Notification', {
      permission: 'default',
      requestPermission: vi.fn(async() => 'granted')
    });

    const suggestion = createNotificationsSuggestion({
      appSettingsSource: {get: () => ({notifications: {suggested: false}})},
      foldersSidebarSource,
      notificationSupported: true,
      onDismiss,
      onEnable,
      setAppSettings
    });

    expect(suggestion.available()).toBe(true);
    const host = suggestion.component();
    document.body.append(host);
    cleanups.push(() => host.unmount());
    await nextTick();

    const row = host.querySelector('[data-testid="notifications-suggestion"]');
    expect(row).toBeTruthy();
    row.click();
    await Promise.resolve();
    expect(setAppSettings).toHaveBeenCalledWith('notifications', 'suggested', true);
    expect(onEnable).toHaveBeenCalledTimes(1);

    host.querySelector('button.btn-icon').click();
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onEnable).toHaveBeenCalledTimes(1);
  });

  it('mounts PasskeySetupSuggestion and dispatches passkey popup & dismiss', async() => {
    const foldersSidebarSource = createSource({isSidebarCollapsed: false});
    const dismissSuggestion = vi.fn();
    const onOpenPasskey = vi.fn((cb) => cb());
    const pendingSuggestions = () => new Set(['SETUP_PASSKEY']);

    const suggestion = createPasskeySetupSuggestion({
      foldersSidebarSource,
      managers: ((__m) => { mockBackend({account: {...__m.appPromoManager}}); return __m; })({appPromoManager: {dismissSuggestion}}),
      onOpenPasskey,
      pendingSuggestions,
      webAuthnSupported: true
    });

    expect(suggestion.available()).toBe(true);
    const host = suggestion.component();
    document.body.append(host);
    cleanups.push(() => host.unmount());
    await nextTick();

    host.querySelector('[data-testid="passkey-setup-suggestion"]').click();
    expect(onOpenPasskey).toHaveBeenCalledTimes(1);
    expect(dismissSuggestion).toHaveBeenCalledWith('SETUP_PASSKEY');

    host.querySelector('button.btn-icon').click();
    expect(dismissSuggestion).toHaveBeenCalledTimes(2);
  });

  it('delegates PendingSuggestion.vue to SidebarSuggestionBanner', async() => {
    const source = createSource({collapsed: false});
    const controller = {
      activate: vi.fn(),
      dismiss: vi.fn(),
      getSnapshot: source.getSnapshot,
      subscribe: source.subscribe
    };
    const target = document.createElement('div');
    document.body.append(target);

    const mount = mountVueRegion({
      component: PendingSuggestion,
      mode: VueRegionMode.PURE_VAPOR,
      props: {controller, kind: 'notifications'},
      target
    });
    cleanups.push(() => mount.unmount());
    await nextTick();

    target.querySelector('[data-testid="pending-suggestion"]').click();
    expect(controller.activate).toHaveBeenCalledWith('notifications');

    target.querySelector('button.btn-icon').click();
    expect(controller.dismiss).toHaveBeenCalledWith('notifications');

    source.set({collapsed: true});
    await nextTick();
    expect(target.querySelector('[data-testid="pending-suggestion-collapsed"]')).toBeTruthy();
  });

  it('renders AccountsLimitPopupContent via Pure Vapor and wires cancel/submit callbacks', async() => {
    const onCancel = vi.fn();
    const onSubmit = vi.fn();

    const element = AccountsLimitPopupContent({onCancel, onSubmit});
    document.body.append(element);
    cleanups.push(() => element.unmount());
    await nextTick();

    expect(element.querySelector('.accounts-limit__pin-count').textContent).toBe(String(MAX_ACCOUNTS_FREE));
    expect(element.querySelector('.accounts-limit__bar-right').textContent).toContain(String(MAX_ACCOUNTS_PREMIUM));
    expect(element.querySelector('.accounts-limit__description').innerHTML).toContain('<b>3</b>');

    element.querySelector('[data-testid="accounts-limit-cancel"]').click();
    expect(onCancel).toHaveBeenCalledTimes(1);

    element.querySelector('[data-testid="accounts-limit-submit"]').click();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});
