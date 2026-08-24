import {mountVue, type VueMountHandle} from '@/vue';
import ChatAdministratorsTab from '@components/vueTabs/ChatAdministratorsTab.vue';
import type {
  ChatAdministratorsSourceFactories,
  ChatAdministratorsTabBridge
} from '@components/vueTabs/chatAdministratorsModel';
import type {AdministratorsSource} from '@components/sidebarRight/tabs/administratorsSource';
import type AppSelectPeers from '@components/appSelectPeers';
import type {AppManagers} from '@lib/managers';
import {getMiddleware} from '@helpers/middleware';

type ChatAdministratorsVueE2EState = {
  permissionCalls: number,
  addCalls: number,
  antiSpamCalls: boolean[],
  destroy: () => void
};

function makeSourceFactories(state: ChatAdministratorsVueE2EState): ChatAdministratorsSourceFactories {
  return {
    chat: async({tab}) => {
      const participant = {
        _: 'channelParticipantAdmin',
        pFlags: {can_edit: true},
        user_id: 20 as UserId,
        promoted_by: 1 as UserId,
        date: 1,
        admin_rights: {_: 'chatAdminRights', pFlags: {change_info: true}}
      } as any;
      let selector: AppSelectPeers;
      const source: AdministratorsSource = {
        canAddAdmins: true,
        antiSpam: {
          checked: true,
          disabled: false,
          toggle: async(checked) => {
            state.antiSpamCalls.push(checked);
          }
        },
        createSelector: (options) => {
          const container = document.createElement('div');
          container.dataset.testid = 'chat-administrators-selector';
          const scrollableContainer = document.createElement('div');
          scrollableContainer.className = 'selector-scrollable';
          const row = document.createElement('button');
          row.type = 'button';
          row.className = 'row row-clickable';
          row.dataset.peerId = (20 as UserId).toPeerId(false).toString();
          row.dataset.testid = 'chat-administrator-row';
          row.textContent = 'Preview admin';
          scrollableContainer.append(row);
          container.append(scrollableContainer);
          tab.content.append(container);
          selector = {
            container,
            participants: new Map([[(20 as UserId).toPeerId(false), participant]]),
            scrollable: {container: scrollableContainer},
            getElementByKey: (key: PeerId | string): HTMLElement | undefined => {
              return key === (20 as UserId).toPeerId(false) ? row : undefined;
            },
            renderResultsFunc: async(_peerIds: PeerId[], _append?: boolean): Promise<void> => {},
            deletePeerId: (_peerId: PeerId): void => {},
            destroy: (): void => {}
          } as unknown as AppSelectPeers;
          row.addEventListener('click', () => options.onSelect((20 as UserId).toPeerId(false), false, new MouseEvent('click')));
          return {selector, loadPromise: Promise.resolve()};
        },
        openAddAdmin: (openPermissions) => {
          state.addCalls++;
          openPermissions(participant);
        },
        openPermissions: () => {
          state.permissionCalls++;
        }
      };
      return source;
    },
    community: async() => {
      throw new Error('community source is not used in this preview');
    }
  };
}

export function mountChatAdministratorsE2E() {
  const middlewareHelper = getMiddleware();
  const host = document.createElement('div');
  host.className = 'chat-administrators-e2e-host';
  const target = document.createElement('div');
  host.append(target);
  document.body.append(host);

  let mount: VueMountHandle | undefined;
  const state: ChatAdministratorsVueE2EState = {
    permissionCalls: 0,
    addCalls: 0,
    antiSpamCalls: [],
    destroy: () => {
      mount?.unmount();
      mount = undefined;
      middlewareHelper.destroy();
      host.remove();
      delete (window as any).__chatAdministratorsVueE2E;
    }
  };
  const tab: ChatAdministratorsTabBridge = {
    header: document.createElement('div'),
    container: host,
    content: host,
    middleware: middlewareHelper.get(),
    managers: {} as AppManagers,
    slider: {} as ChatAdministratorsTabBridge['slider'],
    close: () => true,
    setConfirmationGuard: () => {}
  };

  mount = mountVue({
    component: ChatAdministratorsTab,
    target,
    props: {
      tab,
      payload: {chatId: 10 as ChatId},
      sourceFactories: makeSourceFactories(state)
    }
  });
  (window as any).__chatAdministratorsVueE2E = state;
  return state;
}
