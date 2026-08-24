import {mountVue, type VueMountHandle} from '@/vue';
import AdminRecentActionsTab from '@components/vueTabs/AdminRecentActionsTab.vue';
import type {
  AdminRecentActionsBridge,
  AdminRecentActionsRenderedEntry
} from '@components/vueTabs/adminRecentActionsBridge';
import type {
  AdminRecentActionsManagers,
  AdminRecentActionsTabBridge
} from '@components/vueTabs/adminRecentActionsModel';
import type {AppManagers} from '@lib/managers';

type AdminRecentActionsVueE2EState = {
  logsCalls: number,
  lastLogRequest?: {search?: string, flags?: Record<string, boolean>, admins?: PeerId[]},
  participantCalls: number,
  viewChatCalls: number,
  closed: number,
  destroy: () => void
};

function createLog() {
  return {
    _: 'channelAdminLogEvent',
    id: 1,
    date: 1,
    user_id: 10,
    action: {
      _: 'channelAdminLogEventActionToggleInvites',
      new_value: true
    }
  } as any;
}

function createBridge(state: AdminRecentActionsVueE2EState): AdminRecentActionsBridge {
  return {
    isForum: () => false,
    getPeerTitle: async() => 'Preview admin',
    formatDate: () => {
      const date = document.createElement('span');
      date.textContent = 'Preview date';
      return date;
    },
    resolveEntry: (): AdminRecentActionsRenderedEntry => ({
      group: 'messages',
      icon: 'message',
      renderMessage: (target) => {
        target.textContent = 'Invites changed';
        return () => target.replaceChildren();
      },
      renderExpandableContent: (target) => {
        target.textContent = 'Enabled';
        return () => target.replaceChildren();
      }
    }),
    renderPeerTitle: (target) => {
      target.textContent = 'Preview admin';
      return () => target.replaceChildren();
    },
    onParticipantClick: () => {
      state.participantCalls++;
    },
    onViewChat: () => {
      state.viewChatCalls++;
    }
  };
}

function createManagers(state: AdminRecentActionsVueE2EState): AdminRecentActionsManagers {
  return {
    appChatsManager: {
      getAdminLogs: async(options: Parameters<AdminRecentActionsManagers['appChatsManager']['getAdminLogs']>[0]) => {
        state.logsCalls++;
        state.lastLogRequest = options as typeof state.lastLogRequest;
        return {
          items: options.search ? [] : [createLog()]
        };
      }
    } as unknown as AdminRecentActionsManagers['appChatsManager'],
    appProfileManager: {
      getChannelParticipants: async() => ({
        count: 1,
        participants: [{
          _: 'channelParticipantAdmin',
          user_id: 10
        }]
      })
    } as unknown as AdminRecentActionsManagers['appProfileManager']
  };
}

export function mountAdminRecentActionsE2E() {
  const host = document.createElement('div');
  host.className = 'admin-recent-actions-e2e-host';
  const target = document.createElement('div');
  const scrollable = document.createElement('div');
  scrollable.style.height = '480px';
  scrollable.style.overflow = 'auto';
  scrollable.append(target);
  host.append(scrollable);
  document.body.append(host);

  let mount: VueMountHandle | undefined;
  const state: AdminRecentActionsVueE2EState = {
    logsCalls: 0,
    participantCalls: 0,
    viewChatCalls: 0,
    closed: 0,
    destroy: () => {
      mount?.unmount();
      mount = undefined;
      host.remove();
      delete (window as any).__adminRecentActionsVueE2E;
    }
  };

  const tab: AdminRecentActionsTabBridge = {
    header: document.createElement('div'),
    container: host,
    content: host,
    scrollable: {
      container: scrollable,
      updateThumb: () => {}
    },
    slider: {} as AdminRecentActionsTabBridge['slider'],
    managers: {} as AppManagers,
    close: () => {
      state.closed++;
      return true;
    },
    setConfirmationGuard: () => {}
  };

  mount = mountVue({
    component: AdminRecentActionsTab,
    target,
    props: {
      tab,
      payload: {channelId: 100 as ChatId, isBroadcast: false},
      bridge: createBridge(state),
      managers: createManagers(state)
    }
  });
  document.body.append(tab.header);
  (window as any).__adminRecentActionsVueE2E = state;
  return state;
}
