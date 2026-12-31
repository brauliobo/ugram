import {mountVue} from '@/vue';
import AdminRecentActionsTab from '@components/vueTabs/AdminRecentActionsTab.vue';
import {createAdminRecentActionsPresentation} from '@components/vueTabs/adminRecentActionsPresentation';
import {createFullPeersStore} from '@stores/fullPeers';
import {createPeersStore} from '@stores/peers';
import {patchE2eBackend} from '@/vue/settings/e2eBackendPatch';

function createLog(id = 1, action = {
  _: 'channelAdminLogEventActionToggleInvites',
  new_value: true
}) {
  return {
    _: 'channelAdminLogEvent',
    action,
    date: id,
    id,
    user_id: 10
  };
}

function patchServices(state) {
  return patchE2eBackend({
    chats: {
      getAdminLogs: async(options) => {
        state.logsCalls++;
        state.lastLogRequest = options;
        return {
          items: options.search ? [] : [
            createLog(),
            createLog(2, {
              _: 'channelAdminLogEventActionUpdatePinned',
              message: {_: 'message', id: 44, peer_id: {_: 'peerChannel', channel_id: 100}},
              pFlags: {pinned: true}
            })
          ]
        };
      },
      isForum: async() => false
    },
    profile: {
      getChannelParticipants: async() => ({
        count: 1,
        participants: [{_: 'channelParticipantAdmin', user_id: 10}]
      })
    }
  });
}

function createPresentation() {
  const peers = createPeersStore();
  peers.reconcilePeers({
    [10]: {_: 'user', first_name: 'Preview', id: 10, last_name: 'Admin'},
    [Number(100).toPeerId(true)]: {_: 'channel', id: 100, pFlags: {}, title: 'Preview group'}
  });
  const fullPeers = createFullPeersStore({
    clearInterval() {},
    clearTimeout() {},
    getProfile: async() => ({_: 'userFull', private_forward_name: 'Preview Admin'}),
    now: () => 0,
    setInterval: () => 0,
    setTimeout: () => 0,
    subscribe: () => () => {},
    ttl: 60_000
  });
  return createAdminRecentActionsPresentation({fullPeers, peers});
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
  const presentation = createPresentation();
  let mount;
  const state = {
    closed: 0,
    logMessageCalls: 0,
    logsCalls: 0,
    participantCalls: 0,
    viewChatCalls: 0,
    destroy: () => {
      restoreBackend();
      mount?.unmount();
      mount = undefined;
      presentation.dispose();
      host.remove();
      delete window.__adminRecentActionsVueE2E;
    }
  };
  const restoreBackend = patchServices(state);
  const tab = {
    close: () => {
      state.closed++;
      return true;
    },
    container: host,
    content: host,
    header: document.createElement('div'),
    scrollable: {
      container: scrollable,
      updateThumb() {}
    },
    setConfirmationGuard() {},
    slider: {}
  };
  mount = mountVue({
    component: AdminRecentActionsTab,
    props: {
      navigation: {
        openLogMessage: () => state.logMessageCalls++,
        openParticipantPermissions: () => state.participantCalls++,
        viewChat: () => state.viewChatCalls++
      },
      payload: {channelId: 100, isBroadcast: false},
      presentation,
      tab
    },
    target
  });
  document.body.append(tab.header);
  window.__adminRecentActionsVueE2E = state;
  return state;
}
