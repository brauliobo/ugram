import '@helpers/peerIdPolyfill';
import {mountVue} from '@/vue';
import AddMembersTab from '@components/vueTabs/AddMembersTab.vue';
import {createE2eTab, createTrackedControllerFactory, seedPeer} from '@/vue/settings/peerSelectorE2eFixtures';
import {patchE2eBackend} from '@/vue/settings/e2eBackendPatch';

export function mountAddMembersE2E() {
  seedPeer(17, 'Alice');
  seedPeer(18, 'Bob');
  const host = document.createElement('div');
  host.className = 'add-members-e2e-host';
  document.body.append(host);
  let mount;
  const payload = {
    extraCategories: [{icon: 'bots', key: 'bots', text: 'Bots'}],
    placeholder: 'Search',
    skippable: false,
    takeOut: async(peerIds, extras) => state.submitted.push({extras, peerIds}),
    title: 'GroupAddMembers',
    type: 'chat'
  };
  const state = {
    closed: 0,
    selectorDestroyed: 0,
    submitted: [],
    rejectExternal() {
      payload.attachToPromise(Promise.reject(new Error('expected add-members rejection')));
    },
    destroy() {
      restoreBackend();
      mount?.unmount();
      mount = undefined;
      fixture.middleware.destroy();
      host.remove();
      delete window.__addMembersVueE2E;
    }
  };
  const restoreBackend = patchE2eBackend({
    peers: {
      isAnyGroup: async(peerId) => peerId < 0,
      isUser: async(peerId) => peerId > 0
    },
    users: {
      getContactsPeerIds: async(query) => query.toLowerCase().includes('bob') ? [18] : [17, 18],
      searchContacts: async() => ({my_results: [], results: []})
    },
    dialogs: {getDialogs: async() => ({dialogs: [], isEnd: true})}
  });
  const fixture = createE2eTab(host, state);
  mount = mountVue({
    component: AddMembersTab,
    target: fixture.target,
    props: {
      payload,
      selectorControllerFactory: createTrackedControllerFactory(state),
      tab: fixture.tab
    }
  });
  window.__addMembersVueE2E = state;
  return state;
}
