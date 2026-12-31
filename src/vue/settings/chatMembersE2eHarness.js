import '@helpers/peerIdPolyfill';
import {mountVue} from '@/vue';
import ChatMembersTab from '@components/vueTabs/ChatMembersTab.vue';
import {createE2eTab, createTrackedControllerFactory, seedPeer} from '@/vue/settings/peerSelectorE2eFixtures';
import {patchE2eBackend} from '@/vue/settings/e2eBackendPatch';

export function mountChatMembersE2E() {
  seedPeer(7, 'Participant Seven', {status: {_: 'userStatusOnline'}});
  const host = document.createElement('div');
  host.className = 'chat-members-e2e-host';
  document.body.append(host);
  let mount;
  const state = {
    closed: 0,
    hiddenToggles: [],
    openedAddPeerIds: [],
    openedPeers: [],
    participantLoads: 0,
    permissions: [],
    removedPeers: [],
    selectorDestroyed: 0,
    destroy() {
      restoreBackend();
      mount?.unmount();
      mount = undefined;
      fixture.middleware.destroy();
      host.remove();
      delete window.__chatMembersVueE2E;
    }
  };
  const participant = {_: 'channelParticipant', date: 1700000000, user_id: 7};
  const restoreBackend = patchE2eBackend({
    chats: {
      getChat: async() => ({_: 'chat', id: 42, participants_count: 250, pFlags: {creator: true}, title: 'Members'}),
      hasRights: async() => true,
      isBroadcast: async() => false,
      kickFromChat: async(_chatId, peerId) => state.removedPeers.push(peerId),
      toggleParticipantsHidden: async(_chatId, enabled) => state.hiddenToggles.push(enabled)
    },
    profile: {
      getChannelFull: async() => ({_: 'channelFull', pFlags: {participants_hidden: false}}),
      getParticipants: async() => {
        state.participantLoads++;
        return {_: 'channels.channelParticipants', count: 1, participants: [participant], users: []};
      }
    },
    session: {
      getAppConfig: async() => ({hidden_members_group_size_min: 200})
    }
  });
  const fixture = createE2eTab(host, state);
  mount = mountVue({
    component: ChatMembersTab,
    target: fixture.target,
    props: {
      chatId: 42,
      getAppConfig: async() => ({hidden_members_group_size_min: 200}),
      handleChannelsTooMuch: (getPromise) => getPromise(),
      navigation: {
        openPeer: (peerId) => state.openedPeers.push(peerId),
        openPermissions: (_chatId, _participant, isAdmin) => state.permissions.push(isAdmin)
      },
      openAddMembers: (peerId) => state.openedAddPeerIds.push(Number(peerId.toChatId())),
      selectorControllerFactory: createTrackedControllerFactory(state),
      tab: fixture.tab
    }
  });
  window.__chatMembersVueE2E = state;
  return state;
}

