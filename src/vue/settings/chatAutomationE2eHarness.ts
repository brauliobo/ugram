import '@helpers/peerIdPolyfill';
import type {ConnectedBot, User} from '@layer';
import {getMiddleware, type Middleware} from '@helpers/middleware';
import {mountVue, type VueMountHandle} from '@/vue';
import ChatAutomationTab from '@components/vueTabs/ChatAutomationTab.vue';
import type {
  ChatAutomationManagers,
  ChatAutomationPrimitives,
  ChatAutomationRecipientSelection
} from '@components/vueTabs/chatAutomationModel';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';

type ChatAutomationE2EState = {
  managerCalls: unknown[],
  searchCalls: string[],
  pickerCalls: unknown[],
  cancelCalls: number,
  closeCalls: number,
  closed: boolean,
  confirmClose: boolean,
  selectRecipients: (peerIds: number[], extras?: string[]) => void,
  requestClose: () => Promise<boolean>,
  destroy: () => void
};

function makeConnectedBot(): ConnectedBot.connectedBot {
  return {
    _: 'connectedBot',
    bot_id: 42,
    recipients: {
      _: 'businessBotRecipients',
      pFlags: {exclude_selected: true},
      users: [11],
      exclude_users: [22]
    },
    rights: {
      _: 'businessBotRights',
      pFlags: {reply: true, read_messages: true}
    },
    date: 1700000000,
    device: 'Preview Chromium',
    location: 'Testland'
  };
}

export function mountChatAutomationE2E() {
  const middlewareHelper = getMiddleware();
  const middleware: Middleware = middlewareHelper.get();
  const header = document.createElement('div');
  const target = document.createElement('div');
  const host = document.createElement('div');
  host.className = 'chat-automation-e2e-host';
  host.append(target);
  document.body.append(header, host);

  const managerCalls: unknown[] = [];
  const searchCalls: string[] = [];
  const pickerCalls: unknown[] = [];
  let pickerSelection: ChatAutomationRecipientSelection | undefined;
  let closed = false;
  let closeCalls = 0;
  let cancelCalls = 0;
  let mount: VueMountHandle | undefined;

  const state: ChatAutomationE2EState = {
    managerCalls,
    searchCalls,
    pickerCalls,
    cancelCalls,
    closeCalls,
    closed,
    confirmClose: false,
    selectRecipients: (peerIds, extras) => pickerSelection?.(
      peerIds.map((peerId) => peerId.toPeerId(false)),
      new Set(extras || [])
    ),
    requestClose: async() => true,
    destroy: () => {
      mount?.unmount();
      mount = undefined;
      middlewareHelper.destroy();
      host.remove();
      header.remove();
      delete (window as any).__chatAutomationVueE2E;
    }
  };

  const managers: ChatAutomationManagers = {
    appBusinessManager: {
      searchBusinessBots: async(query) => {
        searchCalls.push(query);
        state.searchCalls = searchCalls;
        return {userIds: [77]};
      },
      updateConnectedBot: async(options) => {
        managerCalls.push(options);
        state.managerCalls = managerCalls;
      }
    },
    appUsersManager: {
      getUser: async(userId) => ({
        _: 'user',
        id: Number(userId),
        username: userId === 42 ? 'preview_bot' : 'candidate_bot',
        pFlags: {}
      } as User.user)
    }
  };

  const primitives: ChatAutomationPrimitives = {
    openRecipientsPicker(options, onSelected) {
      pickerCalls.push(options);
      state.pickerCalls = pickerCalls;
      pickerSelection = onSelected;
    },
    renderBotDialog({container, userId, onAdd}) {
      const dialog = document.createElement('a');
      dialog.className = 'chatlist-chat';
      dialog.dataset.userId = String(userId);
      dialog.textContent = userId === 42 ? 'Preview bot @preview_bot' : 'Candidate bot @candidate_bot';
      if(onAdd) {
        const add = document.createElement('button');
        add.type = 'button';
        add.dataset.testid = 'chat-automation-add-bot';
        add.textContent = 'Add';
        add.addEventListener('click', onAdd);
        dialog.append(add);
      }
      container.append(dialog);
      return () => dialog.remove();
    }
  };

  let tabGuard: Parameters<VueTabBridge['setConfirmationGuard']>[0];
  const tab: VueTabBridge & {container: HTMLElement, middleware: Middleware} = {
    header,
    close: () => {
      closeCalls++;
      closed = true;
      state.closeCalls = closeCalls;
      state.closed = closed;
      return true;
    },
    setConfirmationGuard: (guard) => {
      tabGuard = guard;
    },
    container: host,
    middleware
  };
  mount = mountVue<Record<string, unknown>>({
    component: ChatAutomationTab,
    target,
    props: {
      tab,
      connectedBot: makeConnectedBot(),
      managers,
      primitives,
      confirmPermissionWarning: async() => true,
      confirmPendingBot: async() => state.confirmClose,
      confirmUnsaved: async() => {
        cancelCalls++;
        state.cancelCalls = cancelCalls;
        if(!state.confirmClose) throw new Error('preview cancel');
      }
    }
  });

  state.requestClose = async() => {
    if(!tabGuard) return true;
    try {
      await tabGuard();
      return true;
    } catch{
      return false;
    }
  };
  (window as any).__chatAutomationVueE2E = state;
  return state;
}
