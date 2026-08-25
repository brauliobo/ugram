import '@helpers/peerIdPolyfill';
import {mountVue} from '@/vue';
import {getMiddleware} from '@helpers/middleware';
import ActiveSessionsTab from '@components/vueTabs/ActiveSessionsTab.vue';
import ActiveWebSessionsTab from '@components/vueTabs/ActiveWebSessionsTab.vue';

function createAuthorization(hash, current) {
  return {
    _: 'authorization',
    app_name: current ? 'Ugram' : 'Telegram Desktop',
    app_version: current ? 'Vue Preview' : '5.0',
    country: current ? 'Local' : 'Testland',
    date_active: 1700000000,
    date_created: 1690000000,
    device_model: current ? 'Preview browser' : 'Desktop',
    hash,
    ip: current ? '127.0.0.1' : '192.0.2.10',
    pFlags: {current},
    platform: 'Browser',
    system_version: 'Test OS'
  };
}

function createConnectedBot(device = 'Preview browser') {
  return {_: 'connectedBot', bot_id: 73, date: 1700000000, device, location: 'Testland'};
}

function createWebAuthorization(hash, botId) {
  return {
    _: 'webAuthorization',
    bot_id: botId,
    browser: 'Chromium',
    date_active: 1700000000,
    date_created: 1690000000,
    domain: 'preview.example',
    hash,
    ip: '192.0.2.20',
    platform: 'Linux',
    region: 'Testland'
  };
}

function createEventSource() {
  const listeners = new Map();
  return {
    addEventListener(name, listener) {
      const current = listeners.get(name) || new Set();
      current.add(listener);
      listeners.set(name, current);
    },
    removeEventListener: (name, listener) => listeners.get(name)?.delete(listener),
    dispatch: (name, value) => listeners.get(name)?.forEach((listener) => listener(value))
  };
}

function createHost(className) {
  const host = document.createElement('div');
  host.className = className;
  document.body.append(host);
  return host;
}

export function mountActiveSessionsE2E() {
  const middleware = getMiddleware();
  const eventSource = createEventSource();
  const sessionHost = createHost('active-sessions-e2e-host');
  const webSessionHost = createHost('active-web-sessions-e2e-host');
  const calls = {
    activeAll: 0,
    activeSingle: [],
    bot: [],
    webAll: 0,
    webSingle: []
  };
  const errors = [];
  const mounts = {};
  let activeFailure;
  let activeAllRelease;
  let deferActiveAll = false;
  let destroyed = false;
  let openedConnectedBotId;
  let webCloseCalls = 0;
  let webFailure;

  const state = {
    calls,
    errors,
    destroy() {
      if(destroyed) return;
      destroyed = true;
      mounts.session?.unmount();
      mounts.web?.unmount();
      middleware.destroy();
      sessionHost.remove();
      webSessionHost.remove();
      delete window.__activeSessionsVueE2E;
    },
    dispatchBot: (bot) => eventSource.dispatch('chat_automation_update', bot),
    getSnapshot: () => ({destroyed, openedConnectedBotId, webCloseCalls}),
    releaseActiveAll: () => activeAllRelease?.(true),
    setActiveFailure: (error) => activeFailure = error,
    setDeferActiveAll: (value) => deferActiveAll = value,
    setWebFailure: (error) => webFailure = error
  };
  const throwConfiguredFailure = (kind) => {
    const error = kind === 'active' ? activeFailure : webFailure;
    if(kind === 'active') activeFailure = undefined;
    else webFailure = undefined;
    if(error) throw error;
  };

  const activeSessionsManagers = {
    accountManager: {
      async resetAuthorization(hash) {
        calls.activeSingle.push(String(hash));
        throwConfiguredFailure('active');
        return true;
      },
      async resetAuthorizations() {
        calls.activeAll++;
        throwConfiguredFailure('active');
        if(deferActiveAll) await new Promise((resolve) => activeAllRelease = resolve);
        return true;
      }
    },
    businessManager: {
      async updateConnectedBot({previousBotId}) {
        calls.bot.push(String(previousBotId));
        throwConfiguredFailure('active');
      }
    }
  };
  const webSessionsManagers = {
    seamlessLoginManager: {
      async resetWebAuthorization(hash) {
        calls.webSingle.push(String(hash));
        throwConfiguredFailure('web');
      },
      async resetWebAuthorizations() {
        calls.webAll++;
        throwConfiguredFailure('web');
      }
    }
  };
  const sessionTab = {
    container: sessionHost,
    middleware: middleware.get(),
    openConnectedBot(connectedBot) {
      openedConnectedBotId = Number(connectedBot.bot_id);
    }
  };
  const webSessionTab = {
    close() {
      webCloseCalls++;
      return true;
    },
    container: webSessionHost,
    middleware: middleware.get()
  };

  mounts.session = mountVue({
    component: ActiveSessionsTab,
    target: sessionHost,
    props: {
      authorizations: [createAuthorization(0, true), createAuthorization(11, false), createAuthorization(12, false)],
      connectedBot: createConnectedBot(),
      eventSource,
      managers: activeSessionsManagers,
      onError: ({langPackKey}) => errors.push(langPackKey),
      tab: sessionTab
    }
  });
  mounts.web = mountVue({
    component: ActiveWebSessionsTab,
    target: webSessionHost,
    props: {
      authorizations: [createWebAuthorization(21, 91), createWebAuthorization(22, 92)],
      managers: webSessionsManagers,
      onError: ({langPackKey}) => errors.push(langPackKey),
      tab: webSessionTab
    }
  });
  window.__activeSessionsVueE2E = state;
  return state;
}
