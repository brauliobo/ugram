import '@helpers/peerIdPolyfill';
import {getMiddleware} from '@helpers/middleware';
import {mountVue} from '@/vue';
import ConnectedBotSessionTab from '@components/vueTabs/ConnectedBotSessionTab.vue';
import {patchE2eBackend} from '@/vue/settings/e2eBackendPatch';
import {BACKEND_EVENTS} from '@backend';

function connectedBot(botId = 73, device = 'Preview browser', location = 'Testland') {
  return {_: 'connectedBot', bot_id: botId, date: 1700000000, device, location};
}

function createEventSource() {
  const listeners = new Map();
  return {
    addEventListener: (name, listener) => listeners.set(name, listener),
    removeEventListener(name, listener) {
      if(listeners.get(name) === listener) listeners.delete(name);
    },
    dispatch: (name, value) => listeners.get(name)?.(value)
  };
}

export function mountConnectedBotSessionE2E() {
  const middleware = getMiddleware();
  const eventSource = createEventSource();
  const host = document.createElement('div');
  host.className = 'connected-bot-session-e2e-host';
  document.body.append(host);
  const managerCalls = [];
  const profileCalls = [];
  const errors = [];
  let automationCalls = 0;
  let closeCalls = 0;
  let deferredRelease;
  let deferUpdate = false;
  let mount;
  let updateFailure = false;

  const state = {
    errors,
    managerCalls,
    profileCalls,
    destroy() {
      restoreBackend();
      mount?.unmount();
      mount = undefined;
      middleware.destroy();
      host.remove();
      delete window.__connectedBotSessionVueE2E;
    },
    dispatchUpdate: (nextConnectedBot) => eventSource.dispatch(BACKEND_EVENTS.CHAT_AUTOMATION_UPDATE, nextConnectedBot),
    getSnapshot: () => ({automationCalls, closeCalls}),
    releaseUpdate: () => deferredRelease?.(),
    setDeferUpdate: (value) => deferUpdate = value,
    setUpdateFailure: (value) => updateFailure = value
  };
  const restoreBackend = patchE2eBackend({
    business: {
      async updateConnectedBot({previousBotId}) {
        managerCalls.push(String(previousBotId));
        if(deferUpdate) await new Promise((resolve) => deferredRelease = resolve);
        if(updateFailure) throw new Error('preview update failed');
      }
    }
  });
  const navigation = {
    openAutomation() {
      automationCalls++;
    },
    openProfile(peerId) {
      profileCalls.push(Number(peerId));
    }
  };
  const tab = {
    close() {
      closeCalls++;
      return true;
    },
    middleware: middleware.get()
  };

  mount = mountVue({
    component: ConnectedBotSessionTab,
    target: host,
    props: {
      botTitle: 'Preview bot',
      botUsername: '@preview_bot',
      connectedBot: connectedBot(),
      eventSource,
      navigation,
      onError: ({langPackKey}) => errors.push(langPackKey),
      tab
    }
  });
  window.__connectedBotSessionVueE2E = state;
  return state;
}
