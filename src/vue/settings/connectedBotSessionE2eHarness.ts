import '@helpers/peerIdPolyfill';
import type {ConnectedBot} from '@layer';
import {getMiddleware, type Middleware} from '@helpers/middleware';
import {mountVue, type VueMountHandle} from '@/vue';
import ConnectedBotSessionTab from '@components/vueTabs/ConnectedBotSessionTab.vue';
import type {
  ConnectedBotSessionManagers,
  ConnectedBotSessionNavigation
} from '@components/vueTabs/connectedBotSessionModel';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import type {RootScopeEventSource} from '@/vue/adapters/rootScope';

type ConnectedBotSessionTabBridge = VueTabBridge & {
  middleware: Middleware
};

type ConnectedBotSessionVueE2EState = {
  managerCalls: string[],
  confirmCalls: number,
  automationCalls: number,
  profileCalls: number[],
  errorCalls: number,
  closeCalls: number,
  closed: boolean,
  destroy: () => void,
  dispatchUpdate: (connectedBot?: ConnectedBot.connectedBot) => void,
  setConfirmResult: (result: boolean) => void,
  setUpdateFailure: (value: boolean) => void
};

function connectedBot(botId = 73, device = 'Preview browser', location = 'Testland'): ConnectedBot.connectedBot {
  return {
    _: 'connectedBot',
    bot_id: botId,
    date: 1700000000,
    device,
    location
  } as ConnectedBot.connectedBot;
}

function createEventSource() {
  const listeners = new Map<string, (value: unknown) => void>();
  const source: RootScopeEventSource & {
    dispatch: (name: string, value: unknown) => void
  } = {
    addEventListener(name, listener) {
      listeners.set(name, listener as (value: unknown) => void);
    },
    removeEventListener(name, listener) {
      if(listeners.get(name) === listener) listeners.delete(name);
    },
    dispatch(name, value) {
      listeners.get(name)?.(value);
    }
  };
  return source;
}

export function mountConnectedBotSessionE2E() {
  const middleware = getMiddleware();
  const eventSource = createEventSource();
  const host = document.createElement('div');
  host.className = 'connected-bot-session-e2e-host';
  const target = document.createElement('div');
  target.className = 'connected-bot-session-e2e-target';
  host.append(target);
  document.body.append(host);

  const managerCalls: string[] = [];
  const profileCalls: number[] = [];
  let confirmCalls = 0;
  let automationCalls = 0;
  let errorCalls = 0;
  let closeCalls = 0;
  let closed = false;
  let confirmResult = true;
  let updateFailure = false;
  let mount: VueMountHandle | undefined;

  const state: ConnectedBotSessionVueE2EState = {
    managerCalls,
    confirmCalls,
    automationCalls,
    profileCalls,
    errorCalls,
    closeCalls,
    closed,
    destroy: () => {
      mount?.unmount();
      mount = undefined;
      middleware.destroy();
      host.remove();
      delete (window as any).__connectedBotSessionVueE2E;
    },
    dispatchUpdate: (nextConnectedBot) => {
      eventSource.dispatch('chat_automation_update', nextConnectedBot);
    },
    setConfirmResult: (result) => {
      confirmResult = result;
    },
    setUpdateFailure: (value) => {
      updateFailure = value;
    }
  };

  const managers: ConnectedBotSessionManagers = {
    appBusinessManager: {
      updateConnectedBot: async({previousBotId}) => {
        managerCalls.push(String(previousBotId));
        if(updateFailure) throw new Error('preview update failed');
      }
    }
  };
  const navigation: ConnectedBotSessionNavigation = {
    openAutomation: () => {
      automationCalls++;
      state.automationCalls = automationCalls;
    },
    openProfile: (peerId) => {
      profileCalls.push(Number(peerId));
    }
  };
  const tab: ConnectedBotSessionTabBridge = {
    header: document.createElement('div'),
    close: () => {
      closeCalls++;
      closed = true;
      state.closeCalls = closeCalls;
      state.closed = closed;
      return true;
    },
    setConfirmationGuard: () => {},
    middleware: middleware.get()
  };

  mount = mountVue({
    component: ConnectedBotSessionTab,
    target,
    props: {
      tab,
      connectedBot: connectedBot(),
      navigation,
      managers,
      eventSource,
      botTitle: 'Preview bot',
      botUsername: '@preview_bot',
      confirmTermination: async() => {
        confirmCalls++;
        state.confirmCalls = confirmCalls;
        return confirmResult;
      },
      onError: () => {
        errorCalls++;
        state.errorCalls = errorCalls;
      }
    }
  });

  (window as any).__connectedBotSessionVueE2E = state;
  return state;
}
