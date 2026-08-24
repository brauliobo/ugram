import '@helpers/peerIdPolyfill';
import type {DialogFilter, DialogFilterSuggested, ExportedChatlistInvite, InputPeer} from '@layer';
import type {MyDialogFilter} from '@lib/storages/filters';
import type {ChatFoldersManagers, ChatFoldersNavigation, ChatFoldersPayload, ChatFoldersTabBridge} from '@components/vueTabs/chatFoldersModel';
import type {EditFolderManagers, EditFolderNavigation, EditFolderPayload, EditFolderTabBridge} from '@components/vueTabs/editFolderModel';
import type {MyStoriesBridge, MyStoriesNavigation, MyStoriesPayload, MyStoriesTabBridge} from '@components/vueTabs/myStoriesModel';
import type {ArchivedBridge, ArchivedPayload, ArchivedTabBridge} from '@components/vueTabs/archivedModel';
import ChatFoldersTab from '@components/vueTabs/ChatFoldersTab.vue';
import EditFolderTab from '@components/vueTabs/EditFolderTab.vue';
import MyStoriesTab from '@components/vueTabs/MyStoriesTab.vue';
import ArchivedTab from '@components/vueTabs/ArchivedTab.vue';
import {mountVue, type VueMountHandle} from '@/vue';
import {getMiddleware} from '@helpers/middleware';
import ListenerSetter from '@helpers/listenerSetter';
import {FOLDER_ID_ALL, FOLDER_ID_ARCHIVE} from '@appManagers/constants';
import type {REAL_FOLDER_ID} from '@appManagers/constants';

type E2EState = {
  kind: 'folders' | 'edit' | 'stories' | 'archive',
  closed: number,
  openedFolder?: number,
  suggestedAdded: number,
  settingsChanges: boolean[],
  savedFilter?: MyDialogFilter,
  deleted: number,
  sharedFolderOpened: number,
  archiveOpened: number,
  storyLoaded: number,
  storyDestroyed: number,
  activeFilter?: number,
  clearCount: number,
  archiveDestroyed: number,
  destroy: () => void
};

type Host = {
  host: HTMLDivElement,
  target: HTMLDivElement,
  header: HTMLDivElement,
  content: HTMLDivElement,
  title: HTMLDivElement,
  scrollContainer: HTMLDivElement,
  listenerSetter: ListenerSetter,
  middleware: ReturnType<typeof getMiddleware>,
  mount?: VueMountHandle
};

type ChatFoldersE2EProps = {
  tab: ChatFoldersTabBridge,
  payload: ChatFoldersPayload,
  navigation: ChatFoldersNavigation,
  settings: {
    tabsInSidebar: boolean,
    setTabsInSidebar: (value: boolean) => MaybePromise<void>
  }
};

type EditFolderE2EProps = {
  tab: EditFolderTabBridge,
  payload: EditFolderPayload,
  navigation: EditFolderNavigation,
  deleteFolder: (filterId: number) => MaybePromise<void>
};

type MyStoriesE2EProps = {
  tab: MyStoriesTabBridge,
  payload: MyStoriesPayload,
  bridge: MyStoriesBridge,
  navigation: MyStoriesNavigation
};

type ArchivedE2EProps = {
  tab: ArchivedTabBridge,
  payload: ArchivedPayload,
  bridge: ArchivedBridge
};

function inputPeer(id: number) {
  return {_: 'inputPeerUser', user_id: Math.abs(id), access_hash: Math.abs(id)} as unknown as InputPeer;
}

function filter(id: number, title: string, includePeerIds: PeerId[] = [101 as PeerId]): DialogFilter.dialogFilter {
  return {
    _: 'dialogFilter',
    id,
    title: {_: 'textWithEntities', text: title, entities: []},
    pFlags: {},
    pinned_peers: [],
    include_peers: includePeerIds.map(inputPeer),
    exclude_peers: [],
    pinnedPeerIds: [],
    includePeerIds,
    excludePeerIds: []
  };
}

function suggestedFilter(id: number, title: string): DialogFilterSuggested {
  return {
    _: 'dialogFilterSuggested',
    filter: filter(id, title),
    description: 'Suggested folder'
  } as DialogFilterSuggested;
}

function invite(url = 'https://t.me/+e2e-folder'): ExportedChatlistInvite {
  return {
    _: 'exportedChatlistInvite',
    title: 'E2E folder',
    url,
    peers: [{_: 'peerUser', user_id: 101}]
  } as ExportedChatlistInvite;
}

function createHost(className: string): Host {
  const host = document.createElement('div');
  const target = document.createElement('div');
  const header = document.createElement('div');
  const content = document.createElement('div');
  const title = document.createElement('div');
  const scrollContainer = document.createElement('div');
  const listenerSetter = new ListenerSetter();
  const middleware = getMiddleware();
  host.className = className;
  scrollContainer.className = 'e2e-scrollable';
  host.append(target, header, content, title, scrollContainer);
  document.body.append(host);
  return {host, target, header, content, title, scrollContainer, listenerSetter, middleware};
}

function baseTab(host: Host) {
  return {
    header: host.header,
    close: () => {
      stateFor(host).closed++;
      return true;
    },
    setConfirmationGuard: () => {},
    container: host.host,
    content: host.content,
    title: host.title,
    listenerSetter: host.listenerSetter,
    middleware: host.middleware.get(),
    scrollable: {container: host.scrollContainer, onScrolledBottom: undefined as (() => void) | undefined}
  };
}

const states = new WeakMap<Host, E2EState>();

function stateFor(host: Host) {
  return states.get(host)!;
}

function finish(host: Host, state: E2EState) {
  host.mount?.unmount();
  host.mount = undefined;
  host.listenerSetter.removeAll();
  host.middleware.destroy();
  host.host.remove();
  states.delete(host);
  delete (window as any).__foldersStoriesArchiveVueE2E;
}

function managersForFolders(filters: MyDialogFilter[], state: E2EState): ChatFoldersManagers {
  return {
    filtersStorage: {
      getDialogFilters: async() => filters.slice(),
      getSuggestedDialogsFilters: async() => [suggestedFilter(8, 'Suggested')],
      createDialogFilter: async(next) => {
        state.suggestedAdded++;
        filters.push({...next, id: 9} as MyDialogFilter);
      },
      updateDialogFiltersOrder: async(order) => {
        state.openedFolder = order[0];
      }
    },
    dialogsStorage: {
      getFolderDialogs: async() => [{peerId: 101 as PeerId}, {peerId: -202 as PeerId}]
    },
    appPeersManager: {
      isAnyGroup: async(peerId) => peerId === -202,
      isBroadcast: async() => false
    },
    apiManager: {
      getLimit: async() => 10
    }
  };
}

export function mountChatFoldersE2E() {
  const host = createHost('chat-folders-e2e-host');
  const state: E2EState = {
    kind: 'folders',
    closed: 0,
    suggestedAdded: 0,
    settingsChanges: [],
    deleted: 0,
    sharedFolderOpened: 0,
    archiveOpened: 0,
    storyLoaded: 0,
    storyDestroyed: 0,
    clearCount: 0,
    archiveDestroyed: 0,
    destroy: () => finish(host, state)
  };
  states.set(host, state);
  const filters = [filter(FOLDER_ID_ALL, 'All chats'), filter(7, 'Work'), filter(FOLDER_ID_ARCHIVE, 'Archive')];
  const navigation: ChatFoldersNavigation = {
    openEditFolder: async(nextFilter) => {
      state.openedFolder = nextFilter?.id || 0;
    }
  };
  const tab = {
    ...baseTab(host),
    managers: managersForFolders(filters, state)
  } as unknown as ChatFoldersTabBridge;
  host.mount = mountVue<ChatFoldersE2EProps>({
    component: ChatFoldersTab,
    target: host.target,
    props: {
      tab,
      payload: {filters} as ChatFoldersPayload,
      navigation,
      settings: {
        tabsInSidebar: false,
        setTabsInSidebar: async(value: boolean) => {
          state.settingsChanges.push(value);
        }
      }
    }
  });
  (window as any).__foldersStoriesArchiveVueE2E = state;
  return state;
}

export function mountEditFolderE2E() {
  const host = createHost('edit-folder-e2e-host');
  const initial = filter(7, 'Work');
  initial.pFlags = {contacts: true};
  const state: E2EState = {
    kind: 'edit',
    closed: 0,
    suggestedAdded: 0,
    settingsChanges: [],
    deleted: 0,
    sharedFolderOpened: 0,
    archiveOpened: 0,
    storyLoaded: 0,
    storyDestroyed: 0,
    clearCount: 0,
    archiveDestroyed: 0,
    destroy: () => finish(host, state)
  };
  states.set(host, state);
  const managers: EditFolderManagers = {
    filtersStorage: {
      reloadMissingPeerIds: async() => {},
      getExportedInvites: async() => [invite()],
      createDialogFilter: async(next) => next,
      updateDialogFilter: async(next) => {
        state.savedFilter = next;
        return next;
      },
      exportChatlistInvite: async(next) => ({filter: next as unknown as MyDialogFilter, invite: invite('https://t.me/+new')}),
      deleteExportedInvite: async() => {}
    },
    apiManager: {
      getLimit: async() => 10
    }
  };
  const navigation: EditFolderNavigation = {
    openIncludedChats: async(_filter, type, onSetFilter) => {
      if(type === 'included') onSetFilter({...initial, includePeerIds: [101 as PeerId, 202 as PeerId]} as unknown as DialogFilter.dialogFilter);
    },
    openSharedFolder: async() => {
      state.sharedFolderOpened++;
    }
  };
  const tab = {...baseTab(host), managers} as unknown as EditFolderTabBridge;
  host.mount = mountVue<EditFolderE2EProps>({
    component: EditFolderTab,
    target: host.target,
    props: {
      tab,
      payload: {initFilter: initial} as EditFolderPayload,
      navigation,
      deleteFolder: async() => {
        state.deleted++;
      }
    }
  });
  (window as any).__foldersStoriesArchiveVueE2E = state;
  return state;
}

function createStoriesBridge(state: E2EState): MyStoriesBridge {
  return {
    createProfileList: async({onCountChange, onReady}) => {
      const element = document.createElement('div');
      element.dataset.testid = 'stories-profile-list';
      element.textContent = 'Stories';
      onCountChange(1);
      onReady();
      return {
        element,
        actions: {
          load: async() => {
            state.storyLoaded++;
            return true;
          }
        },
        state: {canEdit: true},
        setAlbum: () => {},
        destroy: () => {
          state.storyDestroyed++;
          element.remove();
        }
      };
    },
    createMenu: async({onOpenArchive}) => {
      const element = document.createElement('button');
      element.type = 'button';
      element.dataset.testid = 'my-stories-menu';
      element.textContent = 'Open archive';
      element.addEventListener('click', onOpenArchive);
      return {element};
    }
  };
}

export function mountMyStoriesE2E() {
  const host = createHost('my-stories-e2e-host');
  const state: E2EState = {
    kind: 'stories',
    closed: 0,
    suggestedAdded: 0,
    settingsChanges: [],
    deleted: 0,
    sharedFolderOpened: 0,
    archiveOpened: 0,
    storyLoaded: 0,
    storyDestroyed: 0,
    clearCount: 0,
    archiveDestroyed: 0,
    destroy: () => finish(host, state)
  };
  states.set(host, state);
  const navigation: MyStoriesNavigation = {
    openArchive: async() => {
      state.archiveOpened++;
    }
  };
  const tab = baseTab(host) as unknown as MyStoriesTabBridge;
  host.mount = mountVue<MyStoriesE2EProps>({
    component: MyStoriesTab,
    target: host.target,
    props: {
      tab,
      payload: {animationData: Promise.resolve(undefined)} as MyStoriesPayload,
      bridge: createStoriesBridge(state),
      navigation
    }
  });
  (window as any).__foldersStoriesArchiveVueE2E = state;
  return state;
}

export function mountArchivedE2E() {
  const host = createHost('archived-e2e-host');
  const state: E2EState = {
    kind: 'archive',
    closed: 0,
    suggestedAdded: 0,
    settingsChanges: [],
    deleted: 0,
    sharedFolderOpened: 0,
    archiveOpened: 0,
    storyLoaded: 0,
    storyDestroyed: 0,
    clearCount: 0,
    archiveDestroyed: 0,
    destroy: () => finish(host, state)
  };
  states.set(host, state);
  const bridge: ArchivedBridge = {
    getCurrentFilterId: () => FOLDER_ID_ALL as REAL_FOLDER_ID,
    createDialogList: async() => ({
      scrollable: {
        container: document.createElement('div'),
        attachBorderListeners: () => {}
      },
      clear: () => {
        state.clearCount++;
      },
      destroy: () => {
        state.archiveDestroyed++;
      }
    }),
    setActiveFilter: async(filterId) => {
      state.activeFilter = filterId;
    },
    mountStoriesList: async({container}) => {
      const button = document.createElement('div');
      button.dataset.testid = 'archived-stories-list';
      button.textContent = 'Archived stories and chats';
      container.append(button);
      return {
        element: container,
        destroy: () => {
          state.storyDestroyed++;
          container.remove();
        }
      };
    },
    createMenu: async() => {
      const element = document.createElement('button');
      element.dataset.testid = 'archived-menu';
      element.textContent = 'Archive menu';
      return {element};
    }
  };
  const tab = baseTab(host) as unknown as ArchivedTabBridge;
  host.mount = mountVue<ArchivedE2EProps>({
    component: ArchivedTab,
    target: host.target,
    props: {
      tab,
      payload: {previousFilterId: FOLDER_ID_ALL as REAL_FOLDER_ID} as ArchivedPayload,
      bridge
    }
  });
  (window as any).__foldersStoriesArchiveVueE2E = state;
  return state;
}
