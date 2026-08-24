import '@helpers/peerIdPolyfill';
import type AppSelectPeers from '@components/appSelectPeers';
import type {AppManagers} from '@lib/managers';
import {getMiddleware} from '@helpers/middleware';
import {mountVue, type VueMountHandle} from '@/vue';
import AddMembersTab from '@components/vueTabs/AddMembersTab.vue';
import type {
  AddMembersSelectorFactory,
  AddMembersTabBridge,
  AddMembersTabPayload
} from '@components/vueTabs/addMembersModel';

type AddMembersE2EState = {
  submitted: {peerIds: PeerId[], extras: Set<string>}[],
  closed: number,
  selectorDestroyed: number,
  destroy: () => void
};

function createSelectorFactory(state: AddMembersE2EState): AddMembersSelectorFactory {
  return (options) => {
    const selected = new Set<PeerId | string>();
    const scrollableContainer = document.createElement('div');
    scrollableContainer.className = 'selector-scrollable';
    const list = document.createElement('div');
    list.className = 'chatlist';
    scrollableContainer.append(list);
    options.appendTo.append(scrollableContainer);

    const renderChoice = (peerId: PeerId, title: string) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'row chatlist-chat';
      row.dataset.peerId = String(peerId);
      row.dataset.testid = `add-members-peer-${String(peerId)}`;
      row.textContent = title;
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      row.append(checkbox);
      row.addEventListener('click', (event) => {
        event.preventDefault();
        if(selected.has(peerId)) selector.remove(peerId);
        else selector.add({key: peerId, title});
        checkbox.checked = selected.has(peerId);
      });
      list.append(row);
    };

    const selector = {
      selected,
      scrollable: {
        container: scrollableContainer,
        append(...elements: (string | Node)[]) {
          scrollableContainer.append(...elements);
        }
      },
      checkbox() {
        const label = document.createElement('label');
        const input = document.createElement('input');
        input.type = 'checkbox';
        label.append(input);
        return label;
      },
      add({key}: {key: PeerId | string}) {
        const added = !selected.has(key);
        selected.add(key);
        if(added) options.onChange?.(selected.size, []);
        return true;
      },
      remove(key: PeerId | string) {
        if(!selected.delete(key)) return false;
        options.onChange?.(selected.size, []);
        return true;
      },
      getSelected() {
        return [...selected];
      },
      addInitial(values: (PeerId | string)[]) {
        values.forEach((key) => selector.add({key}));
      },
      destroy() {
        state.selectorDestroyed++;
      }
    } as unknown as AppSelectPeers;

    renderChoice(17 as PeerId, 'Alice');
    renderChoice(18 as PeerId, 'Bob');
    return selector;
  };
}

export function mountAddMembersE2E() {
  const host = document.createElement('div');
  host.className = 'add-members-e2e-host';
  const target = document.createElement('div');
  const content = document.createElement('div');
  const title = document.createElement('div');
  host.append(target, content, title);
  document.body.append(host);

  const middleware = getMiddleware();
  let mount: VueMountHandle | undefined;
  const state: AddMembersE2EState = {
    submitted: [],
    closed: 0,
    selectorDestroyed: 0,
    destroy() {
      mount?.unmount();
      mount = undefined;
      middleware.destroy();
      host.remove();
      delete (window as any).__addMembersVueE2E;
    }
  };
  const tab: AddMembersTabBridge = {
    header: document.createElement('div'),
    close: () => {
      state.closed++;
      return true;
    },
    setConfirmationGuard: () => {},
    container: host,
    content,
    scrollable: {} as AddMembersTabBridge['scrollable'],
    listenerSetter: {} as AddMembersTabBridge['listenerSetter'],
    middleware: middleware.get(),
    managers: {} as AppManagers,
    slider: {} as AddMembersTabBridge['slider']
  };

  mount = mountVue<{
    tab: AddMembersTabBridge,
    payload: AddMembersTabPayload,
    selectorFactory: AddMembersSelectorFactory
  }>({
    component: AddMembersTab,
    target,
    props: {
      tab,
      payload: {
        title: 'GroupAddMembers',
        placeholder: 'Search',
        type: 'chat',
        skippable: false,
        takeOut: async(peerIds: PeerId[], extras?: Set<string>) => {
          state.submitted.push({peerIds, extras: extras || new Set()});
        }
      },
      selectorFactory: createSelectorFactory(state)
    }
  });

  (window as any).__addMembersVueE2E = state;
  return state;
}
