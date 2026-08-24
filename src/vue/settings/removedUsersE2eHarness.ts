import type AppSelectPeers from '@components/appSelectPeers';
import type {AppManagers} from '@lib/managers';
import {getMiddleware} from '@helpers/middleware';
import {mountVue, type VueMountHandle} from '@/vue';
import RemovedUsersTab from '@components/vueTabs/RemovedUsersTab.vue';
import type {
  RemovedUsersSourceFactories,
  RemovedUsersTabBridge
} from '@components/vueTabs/removedUsersModel';

type RemovedUsersE2EState = {
  addCalls: number,
  selectorDestroyed: number,
  destroy: () => void
};

export function mountRemovedUsersE2E() {
  const host = document.createElement('div');
  host.className = 'removed-users-e2e-host';
  const target = document.createElement('div');
  const content = document.createElement('div');
  host.append(target, content);
  document.body.append(host);
  const middlewareHelper = getMiddleware();
  let mount: VueMountHandle | undefined;
  const state: RemovedUsersE2EState = {
    addCalls: 0,
    selectorDestroyed: 0,
    destroy: () => {
      mount?.unmount();
      mount = undefined;
      middlewareHelper.destroy();
      host.remove();
      delete (window as any).__removedUsersVueE2E;
    }
  };
  const selectorContainer = document.createElement('div');
  const row = document.createElement('div');
  row.dataset.testid = 'removed-user-row';
  row.textContent = 'Removed preview';
  selectorContainer.append(row);
  content.append(selectorContainer);
  const selector = {
    container: selectorContainer,
    scrollable: {container: selectorContainer},
    participants: new Map(),
    destroy: () => {
      state.selectorDestroyed++;
    }
  } as unknown as AppSelectPeers;
  const sourceFactories: RemovedUsersSourceFactories = {
    chat: async() => ({
      canChangePermissions: true,
      caption: 'NoBlockedGroup2',
      createSelector: () => ({selector, loadPromise: Promise.resolve()}),
      openAddParticipant: () => {
        state.addCalls++;
      },
      attachSelectorBehavior: () => {}
    }),
    community: async() => {
      throw new Error('community source is not used in this preview');
    }
  } as unknown as RemovedUsersSourceFactories;
  const tab: RemovedUsersTabBridge = {
    header: document.createElement('div'),
    close: () => true,
    setConfirmationGuard: () => {},
    container: host,
    content,
    middleware: middlewareHelper.get(),
    managers: {} as AppManagers,
    slider: {} as RemovedUsersTabBridge['slider']
  };
  mount = mountVue({
    component: RemovedUsersTab,
    target,
    props: {
      tab,
      payload: {chatId: 10},
      sourceFactories
    }
  });
  (window as any).__removedUsersVueE2E = state;
  return state;
}
