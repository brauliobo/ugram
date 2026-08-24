import '@helpers/peerIdPolyfill';
import type {Authorization, ConnectedBot, WebAuthorization} from '@layer';
import {mountVue, type VueMountHandle} from '@/vue';
import {getMiddleware} from '@helpers/middleware';
import ActiveSessionsTab from '@components/vueTabs/ActiveSessionsTab.vue';
import ActiveWebSessionsTab from '@components/vueTabs/ActiveWebSessionsTab.vue';
import type {ActiveSessionsManagers} from '@components/vueTabs/activeSessionsController';
import type {ActiveWebSessionsManagers} from '@components/vueTabs/activeWebSessionsController';

type ActiveSessionsE2EState = {
  activeSessionResetAuthorizationCalls: string[],
  activeSessionResetAuthorizationsCalls: number,
  connectedBotUpdateCalls: string[],
  openedConnectedBotId?: number,
  webResetAuthorizationCalls: string[],
  webResetAuthorizationsCalls: number,
  webCloseCalls: number,
  destroyed: boolean,
  getSnapshot: () => {
    activeSessionRows: number,
    activeWebSessionRows: number,
    activeSessionsContextMenu: boolean,
    activeWebSessionsClosed: number
  },
  destroy: () => void
};

function createAuthorization(hash: number, current: boolean): Authorization.authorization {
  return {
    _: 'authorization',
    hash,
    app_name: current ? 'Ugram' : 'Telegram Desktop',
    app_version: current ? 'Vue Preview' : '5.0',
    ip: current ? '127.0.0.1' : '192.0.2.10',
    country: current ? 'Local' : 'Testland',
    date_active: 1700000000,
    date_created: 1690000000,
    device_model: current ? 'Preview browser' : 'Desktop',
    system_version: 'Test OS',
    platform: 'Browser',
    pFlags: {current}
  } as Authorization.authorization;
}

function createConnectedBot(): ConnectedBot.connectedBot {
  return {
    _: 'connectedBot',
    bot_id: 73,
    date: 1700000000,
    device: 'Preview browser',
    location: 'Testland'
  } as ConnectedBot.connectedBot;
}

function createWebAuthorization(hash: number, botId: number): WebAuthorization {
  return {
    _: 'webAuthorization',
    hash,
    bot_id: botId,
    domain: 'preview.example',
    browser: 'Chromium',
    platform: 'Linux',
    ip: '192.0.2.20',
    region: 'Testland',
    date_active: 1700000000,
    date_created: 1690000000
  } as WebAuthorization;
}

function createHost(className: string) {
  const host = document.createElement('div');
  host.className = className;
  document.body.append(host);
  return host;
}

export function mountActiveSessionsE2E() {
  const middleware = getMiddleware();
  const sessionHost = createHost('active-sessions-e2e-host');
  const webSessionHost = createHost('active-web-sessions-e2e-host');
  const activeSessionResetAuthorizationCalls: string[] = [];
  const connectedBotUpdateCalls: string[] = [];
  const webResetAuthorizationCalls: string[] = [];
  let activeSessionResetAuthorizationsCalls = 0;
  let webResetAuthorizationsCalls = 0;
  let openedConnectedBotId: number | undefined;
  let webCloseCalls = 0;
  let destroyed = false;
  const mounts: {session?: VueMountHandle, web?: VueMountHandle} = {};
  const state: ActiveSessionsE2EState = {
    activeSessionResetAuthorizationCalls,
    activeSessionResetAuthorizationsCalls,
    connectedBotUpdateCalls,
    openedConnectedBotId,
    webResetAuthorizationCalls,
    webResetAuthorizationsCalls,
    webCloseCalls,
    destroyed,
    getSnapshot: () => ({
      activeSessionRows: sessionHost.querySelectorAll('[data-testid="active-session-row"]').length,
      activeWebSessionRows: webSessionHost.querySelectorAll('[data-testid="active-web-session-row"]').length,
      activeSessionsContextMenu: !!document.querySelector('#active-sessions-contextmenu'),
      activeWebSessionsClosed: webCloseCalls
    }),
    destroy: () => {
      if(destroyed) return;
      destroyed = true;
      mounts.session?.unmount();
      mounts.web?.unmount();
      middleware.destroy();
      sessionHost.remove();
      webSessionHost.remove();
      state.destroyed = true;
      state.openedConnectedBotId = openedConnectedBotId;
    }
  };

  const activeSessionsManagers: ActiveSessionsManagers = {
    accountManager: {
      resetAuthorization: async(hash) => {
        activeSessionResetAuthorizationCalls.push(String(hash));
        return true;
      },
      resetAuthorizations: async() => {
        activeSessionResetAuthorizationsCalls++;
        state.activeSessionResetAuthorizationsCalls = activeSessionResetAuthorizationsCalls;
        return true;
      }
    },
    businessManager: {
      updateConnectedBot: async({previousBotId}) => {
        connectedBotUpdateCalls.push(String(previousBotId));
      }
    }
  };

  const webSessionsManagers: ActiveWebSessionsManagers = {
    seamlessLoginManager: {
      resetWebAuthorization: async(hash) => {
        webResetAuthorizationCalls.push(String(hash));
        return true;
      },
      resetWebAuthorizations: async() => {
        webResetAuthorizationsCalls++;
        state.webResetAuthorizationsCalls = webResetAuthorizationsCalls;
        return true;
      }
    }
  };

  const sessionTab = {
    header: document.createElement('div'),
    close: () => true,
    setConfirmationGuard: () => {},
    container: sessionHost,
    middleware: middleware.get(),
    openConnectedBot: (connectedBot: ConnectedBot.connectedBot) => {
      openedConnectedBotId = Number(connectedBot.bot_id);
      state.openedConnectedBotId = openedConnectedBotId;
    }
  };

  const webSessionTab = {
    header: document.createElement('div'),
    close: () => {
      webCloseCalls++;
      state.webCloseCalls = webCloseCalls;
      return true;
    },
    setConfirmationGuard: () => {},
    container: webSessionHost,
    middleware: middleware.get()
  };

  mounts.session = mountVue({
    component: ActiveSessionsTab,
    target: sessionHost,
    props: {
      tab: sessionTab,
      authorizations: [createAuthorization(0, true), createAuthorization(11, false)],
      connectedBot: createConnectedBot(),
      managers: activeSessionsManagers
    }
  });
  mounts.web = mountVue({
    component: ActiveWebSessionsTab,
    target: webSessionHost,
    props: {
      tab: webSessionTab,
      authorizations: [createWebAuthorization(21, 91), createWebAuthorization(22, 92)],
      managers: webSessionsManagers
    }
  });

  (window as any).__activeSessionsVueE2E = state;
  return state;
}
