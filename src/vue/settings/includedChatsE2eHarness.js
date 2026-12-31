import '@helpers/peerIdPolyfill';
import {mountVue} from '@/vue';
import IncludedChatsTab from '@components/vueTabs/IncludedChatsTab.vue';
import {createE2eTab, createTrackedControllerFactory, seedPeer} from '@/vue/settings/peerSelectorE2eFixtures';
import {patchE2eBackend} from '@/vue/settings/e2eBackendPatch';

function inputPeer(id) {
  return {_: 'inputPeerUser', access_hash: Math.abs(id), user_id: Math.abs(id)};
}

function createFilter(type) {
  return {
    _: 'dialogFilter',
    excludePeerIds: [-202],
    exclude_peers: [inputPeer(-202)],
    id: 7,
    includePeerIds: [101],
    include_peers: [inputPeer(101)],
    pFlags: type === 'included' ? {contacts: true} : {exclude_muted: true},
    pinnedPeerIds: [101, -202],
    pinned_peers: [inputPeer(101), inputPeer(-202)],
    title: {_: 'textWithEntities', entities: [], text: 'E2E folder'}
  };
}

export function mountIncludedChatsE2E(type) {
  seedPeer(101, 'Included Alice');
  seedPeer(-202, 'Included Work group');
  const host = document.createElement('div');
  host.className = `included-chats-e2e-host included-chats-e2e-${type}`;
  document.body.append(host);
  let mount;
  const state = {
    closed: 0,
    mode: type,
    selectorDestroyed: 0,
    destroy() {
      restoreBackend();
      mount?.unmount();
      mount = undefined;
      fixture.middleware.destroy();
      host.remove();
      delete window.__includedChatsVueE2E;
    }
  };
  const restoreBackend = patchE2eBackend({
    peers: {resolvePeerRef: async(id) => inputPeer(Number(id))},
    users: {getContactsPeerIds: async() => [], searchContacts: async() => ({my_results: [], results: []})},
    dialogs: {
      getDialogs: async() => ({dialogs: [{index: 2, peerId: 101}, {index: 1, peerId: -202}], isEnd: true}),
      getFolderDialogs: async() => [{peerId: -202}],
      getDialogFilters: async() => [{id: 3, title: {text: 'Work'}}]
    }
  });
  const fixture = createE2eTab(host, state);
  mount = mountVue({
    component: IncludedChatsTab,
    target: fixture.target,
    props: {
      filter: createFilter(type),
      getAppConfig: async() => ({dialog_filters_chats_limit_default: 10, dialog_filters_chats_limit_premium: 20}),
      onSetFilter: (filter) => state.saved = filter,
      selectorControllerFactory: createTrackedControllerFactory(state),
      tab: fixture.tab,
      type
    }
  });
  window.__includedChatsVueE2E = state;
  return state;
}
