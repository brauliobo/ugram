import '@helpers/peerIdPolyfill';
import type AppSearch from '@components/appSearch';
import type InputSearch from '@components/inputSearch';
import {getMiddleware} from '@helpers/middleware';
import {mountVue, type VueMountHandle} from '@/vue';
import PrivateSearchTab from '@components/vueTabs/PrivateSearchTab.vue';
import type {PrivateSearchTabBridge} from '@components/vueTabs/privateSearchModel';

type PrivateSearchE2EState = {
  begins: {peerId: PeerId, threadId: number, query: string}[],
  resets: number,
  destroy: () => void
};

export function mountPrivateSearchE2E() {
  const host = document.createElement('div');
  host.className = 'private-search-e2e-host';
  const target = document.createElement('div');
  const title = document.createElement('div');
  const header = document.createElement('div');
  host.append(header, target, title);
  document.body.append(host);

  const middleware = getMiddleware();
  let mount: VueMountHandle | undefined;
  const state: PrivateSearchE2EState = {
    begins: [],
    resets: 0,
    destroy() {
      mount?.unmount();
      mount = undefined;
      middleware.destroy();
      host.remove();
      delete (window as any).__privateSearchVueE2E;
    }
  };
  const tab: PrivateSearchTabBridge = {
    header,
    title,
    container: host,
    close: () => true,
    setConfirmationGuard: () => {},
    scrollable: {} as PrivateSearchTabBridge['scrollable'],
    middleware: middleware.get(),
    listenerSetter: {} as PrivateSearchTabBridge['listenerSetter']
  };
  const searchFactory = (_container: HTMLElement, _input: InputSearch) => ({
    beginSearch(peerId: PeerId, threadId: number, query: string) {
      state.begins.push({peerId, threadId, query});
    },
    reset() {
      state.resets++;
    }
  } as unknown as AppSearch);

  mount = mountVue({
    component: PrivateSearchTab,
    target,
    props: {
      tab,
      payload: {
        peerId: 31 as PeerId,
        threadId: 4,
        query: 'invoice'
      },
      searchFactory,
      openSidebar: () => Promise.resolve()
    }
  });

  (window as any).__privateSearchVueE2E = state;
  return state;
}
