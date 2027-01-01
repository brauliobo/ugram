import '@helpers/peerIdPolyfill';
import {getMiddleware} from '@helpers/middleware';
import {mountVue} from '@/vue';
import PrivateSearchTab from '@components/vueTabs/PrivateSearchTab.vue';
import {patchE2eBackend} from '@/vue/settings/e2eBackendPatch';

function makeMessage(mid, query) {
  return {
    _: 'message',
    id: mid,
    mid,
    peerId: 31,
    fromId: 12,
    date: 1_700_000_000 + mid,
    message: `${query} result ${mid}`,
    pFlags: {}
  };
}

function createAvatarController(options) {
  const snapshot = {
    color: 'blue',
    error: undefined,
    forum: false,
    hasPhoto: false,
    icon: undefined,
    imageError: false,
    imageUrl: undefined,
    initials: 'IC',
    label: 'Initial Contact',
    loading: false,
    monoforum: false,
    peerId: options.peerId,
    size: options.size,
    subscribed: false,
    videoError: undefined,
    videoStartTs: 0,
    videoUrl: undefined
  };
  return {
    dispose() {},
    getSnapshot: () => snapshot,
    imageFailed() {},
    refresh: async() => undefined,
    subscribe: () => () => {},
    update: async() => undefined,
    videoFailed() {}
  };
}

export function mountPrivateSearchE2E() {
  const host = document.createElement('div');
  host.className = 'private-search-e2e-host';
  host.style.cssText = 'width:420px;height:640px;display:grid;grid-template-rows:auto 1fr';
  const header = document.createElement('div');
  const title = document.createElement('div');
  const target = document.createElement('div');
  header.append(title);
  host.append(header, target);
  document.body.append(host);
  const middlewareHelper = getMiddleware();
  const peers = new Map([[12, {_: 'user', id: 12, first_name: 'Initial', last_name: 'Contact', pFlags: {}}]]);
  const peersAdapter = {
    getPeer: (peerId) => peers.get(peerId),
    subscribe: () => () => {}
  };
  const state = {
    searches: [],
    opened: [],
    dates: 0,
    sidebarOpens: 0,
    destroy() {
      restoreBackend();
      mount?.unmount();
      mount = undefined;
      middlewareHelper.destroy();
      host.remove();
      delete window.__privateSearchVueE2E;
    }
  };
  const restoreBackend = patchE2eBackend({
    messages: {
      async getHistory(request) {
        state.searches.push(request);
        const mids = request.offsetId ? [21, 20, 19, 18] : Array.from({length: 20}, (_, index) => 40 - index);
        return {count: 23, messages: mids.map((mid) => makeMessage(mid, request.query))};
      },
      async getMessageByPeer() {
        return undefined;
      }
    }
  });
  const actions = {
    openDatePicker(onPick) {
      state.dates++;
      onPick?.(1_700_000_000);
    },
    openMessage(row, query) {
      state.opened.push({mid: row.mid, peerId: row.openPeerId, query});
    },
    async openSidebar() {
      state.sidebarOpens++;
    }
  };
  const tab = {
    header,
    title,
    container: host,
    middlewareHelper,
    close: () => true
  };
  let mount = mountVue({
    component: PrivateSearchTab,
    target,
    props: {
      actions,
      avatarControllerFactory: createAvatarController,
      debounceMs: 0,
      peersAdapter,
      payload: {
        peerId: 31,
        threadId: 4,
        query: 'invoice',
        onDatePick: () => state.datePicked = true
      },
      tab
    }
  });
  window.__privateSearchVueE2E = state;
  return state;
}
