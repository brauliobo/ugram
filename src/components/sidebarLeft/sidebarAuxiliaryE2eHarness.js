import {mountVueRegion, VueRegionMode} from '@/vue';
import BirthdaySuggestion from '@components/sidebarLeft/BirthdaySuggestion.vue';
import GlobalPostsSearch from '@components/sidebarLeft/GlobalPostsSearch.vue';
import {createGlobalPostsSearchController} from '@components/sidebarLeft/globalPostsSearchController';
import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';
import backend from '@backend';

function createAccessor(initial) {
  const source = createObservableSnapshot(initial);
  return createSnapshotAccessor(source);
}

function createBirthdayController(state) {
  const source = createObservableSnapshot({
    collapsed: false,
    contactBirthdays: undefined,
    firstName: '',
    ...state
  }, {equals: () => false});
  return {
    dismissContacts: () => {},
    dismissSetup() {
      window.__sidebarAuxiliaryVueE2E.birthdayDismissals++;
    },
    getSnapshot: source.getSnapshot,
    openBirthdayContacts: () => {},
    openSetup() {
      window.__sidebarAuxiliaryVueE2E.birthdayOpens++;
    },
    subscribe: source.subscribe
  };
}

export function mountSidebarAuxiliaryE2E() {
  const state = window.__sidebarAuxiliaryVueE2E = {
    birthdayDismissals: 0,
    birthdayOpens: 0,
    destroyed: false,
    listBindings: 0,
    openedResults: [],
    requests: []
  };
  const host = document.createElement('main');
  host.className = 'sidebar-auxiliary-e2e-host';
  const birthdayTarget = document.createElement('section');
  const searchTarget = document.createElement('section');
  host.append(birthdayTarget, searchTarget);
  document.body.append(host);
  const premium = createAccessor(true);
  const pages = [
    Array.from({length: 30}, (_, index) => ({mid: index + 1, peerId: index + 101})),
    [{mid: 31, peerId: 201}, {mid: 32, peerId: 202}]
  ];
  const originalCheckSearchPostsFlood = backend.messages.checkGlobalPostSearchQuota;
  const originalGetHistory = backend.messages.getHistory;
  backend.messages.checkGlobalPostSearchQuota = async() => ({
    pFlags: {query_is_free: true},
    remains: 3,
    total_daily: 5
  });
  backend.messages.getHistory = async(options) => {
    state.requests.push({
      nextRate: options.nextRate,
      offsetId: options.offsetId,
      offsetPeerId: options.offsetPeerId,
      query: options.query
    });
    return {messages: pages.shift() || [], nextRate: state.requests.length};
  };
  const searchController = createGlobalPostsSearchController({
    bindResultList(list) {
      state.listBindings++;
      list.addEventListener('click', (event) => {
        const result = event.target.closest('[data-result-mid]');
        if(result) state.openedResults.push(Number(result.dataset.resultMid));
      });
    },
    premium,
    renderResults: async({messages, query}) => messages.map((message) => {
      const result = document.createElement('button');
      result.type = 'button';
      result.className = 'global-post-result';
      result.dataset.resultMid = String(message.mid);
      result.textContent = `Result ${message.mid}: ${query}`;
      return result;
    })
  });
  const birthdayController = createBirthdayController();
  const birthdayMount = mountVueRegion({
    component: BirthdaySuggestion,
    mode: VueRegionMode.PURE_VAPOR,
    props: {controller: birthdayController, kind: 'setup'},
    target: birthdayTarget
  });
  const searchMount = mountVueRegion({
    component: GlobalPostsSearch,
    mode: VueRegionMode.PURE_VAPOR,
    props: {controller: searchController},
    target: searchTarget
  });

  Object.assign(state, {
    destroy() {
      if(state.destroyed) return;
      state.destroyed = true;
      backend.messages.checkGlobalPostSearchQuota = originalCheckSearchPostsFlood;
      backend.messages.getHistory = originalGetHistory;
      searchController.dispose();
      searchMount.unmount();
      birthdayMount.unmount();
      host.remove();
    },
    loadMore: searchController.loadMore,
    setQuery: searchController.setQuery
  });
  return state;
}
