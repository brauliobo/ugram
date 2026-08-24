import '@helpers/peerIdPolyfill';
import type {InputPeer} from '@layer';
import type ListenerSetter from '@helpers/listenerSetter';
import type AppSelectPeers from '@components/appSelectPeers';
import type {AppManagers} from '@lib/managers';
import {getMiddleware} from '@helpers/middleware';
import {mountVue, type VueMountHandle} from '@/vue';
import IncludedChatsTab from '@components/vueTabs/IncludedChatsTab.vue';
import type {
  IncludedChatsDialogRenderer,
  IncludedChatsSelector,
  IncludedChatsSelectorFactory,
  IncludedChatsTabBridge,
  IncludedChatsE2EProps
} from '@components/vueTabs/includedChatsTypes';
import type {IncludedChatsFilter, IncludedChatsType} from '@components/vueTabs/includedChatsModel';
import ListenerSetterClass from '@helpers/listenerSetter';

type IncludedChatsE2EState = {
  mode: IncludedChatsType,
  saved?: IncludedChatsFilter,
  closed: number,
  selectorDestroyed: number,
  destroy: () => void
};

function inputPeer(id: number) {
  return {_: 'inputPeerUser', user_id: Math.abs(id), access_hash: Math.abs(id)} as unknown as InputPeer;
}

function createFilter(type: IncludedChatsType): IncludedChatsFilter {
  return {
    _: 'dialogFilter',
    id: 7,
    title: {_: 'textWithEntities', text: 'E2E folder', entities: []},
    pFlags: type === 'included' ? {contacts: true} : {exclude_muted: true},
    pinned_peers: [inputPeer(101), inputPeer(202)],
    include_peers: [inputPeer(101)],
    exclude_peers: [inputPeer(202)],
    pinnedPeerIds: [101 as PeerId, -202 as PeerId],
    includePeerIds: [101 as PeerId],
    excludePeerIds: [-202 as PeerId]
  };
}

function createSelectorFactory(state: IncludedChatsE2EState): IncludedChatsSelectorFactory {
  return (options) => {
    const container = document.createElement('div');
    const list = document.createElement('div');
    const selected = new Set() as IncludedChatsSelector['selected'];
    container.className = 'selector included-chats-selector-legacy';
    list.className = 'chatlist';
    container.append(list);
    options.appendTo.append(container);

    const selector = {
      container,
      list,
      selected,
      add({key}: Parameters<AppSelectPeers['add']>[0]) {
        selected.add(key);
        options.onChange(selected.size);
        return true;
      },
      remove(key: PeerId | string) {
        selected.delete(key);
        options.onChange(selected.size);
        return true;
      },
      addInitial(values: (PeerId | string)[]) {
        values.forEach((value) => selected.add(value));
        options.onChange(selected.size);
      },
      getSelected() {
        return [...selected];
      },
      checkbox(checked = false) {
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = checked;
        return checkbox;
      },
      destroy() {
        state.selectorDestroyed++;
        container.remove();
      }
    } as unknown as IncludedChatsSelector;

    (list as any).__includedChatsSelector = selector;
    void options.renderResultsFunc([101 as PeerId, -202 as PeerId]);
    return selector;
  };
}

function createDialogRenderer(): IncludedChatsDialogRenderer {
  return ({peerId, container, selected, createCheckbox}) => {
    const row = document.createElement('div');
    const lastMessageSpan = document.createElement('span');
    const checkbox = createCheckbox(selected);
    row.className = 'row chatlist-chat';
    row.dataset.peerId = String(peerId);
    row.dataset.testid = `included-peer-${String(peerId)}`;
    row.textContent = peerId === 101 ? 'Included Alice' : 'Included Work group';
    lastMessageSpan.className = 'last-message';
    row.append(checkbox, lastMessageSpan);
    container.append(row);

    checkbox.addEventListener('change', () => {
      const selector = (container as any).__includedChatsSelector as IncludedChatsSelector | undefined;
      if(checkbox.checked) selector?.add({key: peerId, scroll: false});
      else selector?.remove(peerId);
    });
    return lastMessageSpan;
  };
}

export function mountIncludedChatsE2E(type: IncludedChatsType) {
  const host = document.createElement('div');
  const target = document.createElement('div');
  const header = document.createElement('div');
  const content = document.createElement('div');
  const title = document.createElement('div');
  const listenerSetter: ListenerSetter = new ListenerSetterClass();
  const middlewareHelper = getMiddleware();
  host.className = `included-chats-e2e-host included-chats-e2e-${type}`;
  host.append(target, header, content, title);
  document.body.append(host);

  let mount: VueMountHandle | undefined;
  const state: IncludedChatsE2EState = {
    mode: type,
    closed: 0,
    selectorDestroyed: 0,
    destroy() {
      mount?.unmount();
      mount = undefined;
      listenerSetter.removeAll();
      middlewareHelper.destroy();
      host.remove();
      delete (window as any).__includedChatsVueE2E;
    }
  };
  const tab: IncludedChatsTabBridge = {
    header,
    close: () => {
      state.closed++;
      return true;
    },
    setConfirmationGuard: () => {},
    container: host,
    content,
    title,
    listenerSetter,
    middleware: middlewareHelper.get(),
    managers: {
      appUsersManager: {getContacts: async(): Promise<never[]> => []},
      appPeersManager: {getInputPeerById: async(id: PeerId) => inputPeer(Number(id))},
      filtersStorage: {getDialogFilters: async(): Promise<never[]> => []},
      dialogsStorage: {getFolderDialogs: async(): Promise<never[]> => []}
    } as unknown as AppManagers
  };

  mount = mountVue<IncludedChatsE2EProps>({
    component: IncludedChatsTab,
    target,
    props: {
      tab,
      filter: createFilter(type),
      type,
      onSetFilter: (filter) => {
        state.saved = filter;
      },
      selectorFactory: createSelectorFactory(state),
      dialogRenderer: createDialogRenderer(),
      getAppConfig: async() => ({
        dialog_filters_chats_limit_default: 10,
        dialog_filters_chats_limit_premium: 20
      })
    }
  });

  (window as any).__includedChatsVueE2E = state;
  return state;
}
