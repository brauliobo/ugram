import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {nextTick} from 'vue';
import '@helpers/peerIdPolyfill';

vi.mock('@lib/langPack', () => {
  const I18n = {
    format: (key, _plain, args) => args?.length ? `${key}:${args.join(',')}` : key,
    getIsRTL: () => false,
    getSnapshot: () => ({isRTL: false}),
    subscribe: () => () => {},
    IntlDateElement: class IntlDateElement {
      constructor({date} = {}) {
        this.element = document.createElement('span');
        this.element.textContent = date ? new Date(date).toISOString() : '';
      }
      update() {}
    }
  };
  return {default: I18n, I18n};
});

vi.mock('@components/toast', () => ({
  toastNew: vi.fn()
}));

vi.mock('@components/vueTabs/SessionAvatar.vue', () => ({
  default: {
    __vapor: true,
    name: 'SessionAvatarStub',
    props: ['peerId', 'size', 'middleware'],
    setup() {
      const el = document.createElement('span');
      el.className = 'session-avatar-stub';
      return el;
    }
  }
}));

import {mountVueRegion, VueRegionMode} from '@/vue';
import {
  AUTHORIZATION_TTL_OPTIONS,
  createActiveSessionsController
} from '@components/vueTabs/activeSessionsController';
import ActiveSessionsTab from '@components/vueTabs/ActiveSessionsTab.vue';
import ProxySettingsTab from '@components/vueTabs/ProxySettingsTab.vue';

function createAuth(hash, current = false) {
  return {
    _: 'authorization',
    app_name: current ? 'Ugram' : 'Telegram Desktop',
    app_version: '1.0',
    country: 'Testland',
    date_active: 1700000000,
    date_created: 1690000000,
    device_model: 'Desktop',
    hash,
    ip: '127.0.0.1',
    pFlags: {current},
    platform: 'Linux',
    system_version: 'Ubuntu'
  };
}

async function flushMicrotasks() {
  await Promise.resolve();
  await Promise.resolve();
  await nextTick();
}

describe('Active Sessions Auto-Terminate TTL', () => {
  beforeEach(() => {
    document.body.replaceChildren();
  });

  afterEach(() => {
    document.body.replaceChildren();
  });

  it('loads authorization_ttl_days from getAuthorizations and updates via setAuthorizationTTL', async() => {
    const getAuthorizations = vi.fn(async() => ({
      authorizations: [createAuth(0, true)],
      authorization_ttl_days: 180
    }));
    const setAuthorizationTTL = vi.fn(async() => true);
    const onError = vi.fn();

    const controller = createActiveSessionsController({
      authorizations: [createAuth(0, true)],
      managers: {
        accountManager: {
          getAuthorizations,
          setAuthorizationTTL,
          resetAuthorization: vi.fn(async() => true),
          resetAuthorizations: vi.fn(async() => true)
        },
        businessManager: {
          updateConnectedBot: vi.fn(async() => undefined)
        }
      },
      onError
    });

    await flushMicrotasks();
    expect(getAuthorizations).toHaveBeenCalledTimes(1);
    expect(controller.getSnapshot().authorizationTtlDays).toBe(180);

    // No-op when same TTL is selected
    expect(await controller.setAuthorizationTtl(180)).toBe(true);
    expect(setAuthorizationTTL).not.toHaveBeenCalled();

    // Update to 30 days
    expect(await controller.setAuthorizationTtl(30)).toBe(true);
    expect(setAuthorizationTTL).toHaveBeenCalledWith(30);
    expect(controller.getSnapshot().authorizationTtlDays).toBe(30);

    // Roll back on server failure
    const err = new Error('RPC_FAILED');
    setAuthorizationTTL.mockRejectedValueOnce(err);
    expect(await controller.setAuthorizationTtl(365)).toBe(false);
    expect(controller.getSnapshot().authorizationTtlDays).toBe(30);
    expect(onError).toHaveBeenCalledWith(err);

    controller.dispose();
  });

  it('renders If inactive for selector in ActiveSessionsTab.vue with server TTL and invokes setAuthorizationTTL', async() => {
    const getAuthorizations = vi.fn(async() => ({
      authorizations: [createAuth(0, true), createAuth(42, false)],
      authorization_ttl_days: 90
    }));
    const setAuthorizationTTL = vi.fn(async() => true);
    const host = document.createElement('div');
    const container = document.createElement('div');
    document.body.append(host, container);

    const handle = mountVueRegion({
      component: ActiveSessionsTab,
      target: host,
      mode: VueRegionMode.PURE_VAPOR,
      props: {
        authorizations: [createAuth(0, true), createAuth(42, false)],
        managers: {
          accountManager: {
            getAuthorizations,
            setAuthorizationTTL,
            resetAuthorization: vi.fn(async() => true),
            resetAuthorizations: vi.fn(async() => true)
          },
          businessManager: {
            updateConnectedBot: vi.fn(async() => undefined)
          }
        },
        tab: {
          container,
          middleware: () => true,
          openConnectedBot: vi.fn()
        }
      }
    });

    await flushMicrotasks();

    const section = host.querySelector('[data-testid="active-sessions-ttl-section"]');
    expect(section).not.toBeNull();
    expect(section.textContent).toContain('If inactive for');

    const select = host.querySelector('[data-testid="active-sessions-ttl-select"]');
    expect(select).not.toBeNull();
    expect(select.getAttribute('data-value')).toBe('90');

    select.click();
    await flushMicrotasks();

    const optionValues = [...document.body.querySelectorAll('.standard-select-menu .standard-select-option')]
      .map((opt) => Number(opt.getAttribute('data-value')));
    expect(optionValues).toEqual(AUTHORIZATION_TTL_OPTIONS.map((opt) => opt.days));
    expect(optionValues).toEqual([7, 30, 90, 180, 365]);

    document.body.querySelector('.standard-select-menu [data-value="365"]').click();
    await flushMicrotasks();

    expect(setAuthorizationTTL).toHaveBeenCalledWith(365);
    expect(select.getAttribute('data-value')).toBe('365');

    handle.unmount();
  });
});

describe('ProxySettingsTab.vue', () => {
  let prevElectronHelpers;

  beforeEach(() => {
    document.body.replaceChildren();
    prevElectronHelpers = window.electronHelpers;
    delete window.electronHelpers;
  });

  afterEach(() => {
    document.body.replaceChildren();
    if(prevElectronHelpers !== undefined) {
      window.electronHelpers = prevElectronHelpers;
    } else {
      delete window.electronHelpers;
    }
  });

  it('gracefully explains Electron desktop support when opened in pure web mode', async() => {
    const host = document.createElement('div');
    document.body.append(host);

    const handle = mountVueRegion({
      component: ProxySettingsTab,
      target: host,
      mode: VueRegionMode.PURE_VAPOR,
      props: {}
    });

    await flushMicrotasks();

    const notice = host.querySelector('[data-testid="proxy-web-notice"]');
    expect(notice).not.toBeNull();
    expect(notice.textContent).toContain('Electron desktop app');

    const toggle = host.querySelector('[data-testid="proxy-use-toggle"]');
    expect(toggle).not.toBeNull();
    expect(toggle.disabled).toBe(true);
    expect(host.querySelector('[data-testid="proxy-list-section"]')).toBeNull();

    handle.unmount();
  });

  it('supports Use Proxy toggle, Add, Edit, Delete, and Test Connection with latency badges in desktop mode', async() => {
    const state = {
      enabled: false,
      activeId: 'p1',
      proxies: [{
        id: 'p1',
        type: 'socks5',
        host: '127.0.0.1',
        port: 1080,
        username: 'dev',
        password: 'pw'
      }]
    };
    const snapshot = () => ({
      enabled: state.enabled,
      activeId: state.activeId,
      proxies: state.proxies.map((p) => ({...p}))
    });

    const proxyApi = {
      getState: vi.fn(async() => snapshot()),
      setEnabled: vi.fn(async(next) => {
        state.enabled = Boolean(next);
        return snapshot();
      }),
      setActive: vi.fn(async(id) => {
        state.activeId = id;
        return snapshot();
      }),
      saveProxy: vi.fn(async(input) => {
        const id = input.id || `p${state.proxies.length + 1}`;
        const next = {...input, id};
        const idx = state.proxies.findIndex((p) => p.id === id);
        if(idx >= 0) state.proxies[idx] = next;
        else state.proxies.push(next);
        if(!state.activeId) state.activeId = id;
        return snapshot();
      }),
      deleteProxy: vi.fn(async(id) => {
        state.proxies = state.proxies.filter((p) => p.id !== id);
        if(state.activeId === id) {
          state.activeId = state.proxies[0]?.id || null;
          if(!state.activeId) state.enabled = false;
        }
        return snapshot();
      }),
      testProxy: vi.fn(async() => ({ok: true, latencyMs: 42, error: null}))
    };

    const host = document.createElement('div');
    document.body.append(host);

    const handle = mountVueRegion({
      component: ProxySettingsTab,
      target: host,
      mode: VueRegionMode.PURE_VAPOR,
      props: {proxyApi}
    });

    await flushMicrotasks();

    expect(host.querySelector('[data-testid="proxy-web-notice"]')).toBeNull();
    expect(host.querySelectorAll('[data-testid="proxy-item"]')).toHaveLength(1);

    // Master toggle
    const toggle = host.querySelector('[data-testid="proxy-use-toggle"]');
    expect(toggle.disabled).toBe(false);
    toggle.checked = true;
    toggle.dispatchEvent(new Event('change', {bubbles: true}));
    await flushMicrotasks();
    expect(proxyApi.setEnabled).toHaveBeenCalledWith(true);

    // Test connection on saved proxy
    host.querySelector('[data-testid="proxy-test-button"]').click();
    await flushMicrotasks();
    expect(proxyApi.testProxy).toHaveBeenCalledWith('p1');
    expect(host.querySelector('[data-testid="proxy-status-badge"]').textContent).toContain('42 ms');

    // Add a new HTTP proxy
    host.querySelector('[data-testid="proxy-add-button"]').click();
    await flushMicrotasks();

    const typeSelect = host.querySelector('[data-testid="proxy-form-type"]');
    typeSelect.click();
    await flushMicrotasks();
    document.body.querySelector('.standard-select-menu [data-value="http"]').click();
    await flushMicrotasks();

    const hostInput = host.querySelector('[data-testid="proxy-form-host"]');
    hostInput.value = 'proxy.example.com';
    hostInput.dispatchEvent(new Event('input', {bubbles: true}));

    const portInput = host.querySelector('[data-testid="proxy-form-port"]');
    portInput.value = '8080';
    portInput.dispatchEvent(new Event('input', {bubbles: true}));

    host.querySelector('[data-testid="proxy-editor-form"]').dispatchEvent(new Event('submit', {bubbles: true, cancelable: true}));
    await flushMicrotasks();

    expect(proxyApi.saveProxy).toHaveBeenCalledWith({
      type: 'http',
      host: 'proxy.example.com',
      port: 8080,
      username: '',
      password: ''
    });
    expect(host.querySelectorAll('[data-testid="proxy-item"]')).toHaveLength(2);

    // Edit existing proxy
    host.querySelectorAll('[data-testid="proxy-edit-button"]')[0].click();
    await flushMicrotasks();
    const editPort = host.querySelector('[data-testid="proxy-form-port"]');
    editPort.value = '1081';
    editPort.dispatchEvent(new Event('input', {bubbles: true}));
    host.querySelector('[data-testid="proxy-editor-form"]').dispatchEvent(new Event('submit', {bubbles: true, cancelable: true}));
    await flushMicrotasks();

    expect(proxyApi.saveProxy).toHaveBeenLastCalledWith({
      id: 'p1',
      type: 'socks5',
      host: '127.0.0.1',
      port: 1081,
      username: 'dev',
      password: 'pw'
    });

    // Delete second proxy
    host.querySelectorAll('[data-testid="proxy-delete-button"]')[1].click();
    await flushMicrotasks();
    expect(proxyApi.deleteProxy).toHaveBeenCalledWith('p2');
    expect(host.querySelectorAll('[data-testid="proxy-item"]')).toHaveLength(1);

    handle.unmount();
  });
});
