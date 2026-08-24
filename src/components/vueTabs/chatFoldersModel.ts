import type {DialogFilter, DialogFilterSuggested} from '@layer';
import type {FormatterArguments, LangPackKey} from '@lib/langPack';
import type {MyDialogFilter} from '@lib/storages/filters';
import copy from '@helpers/object/copy';
import {FOLDER_ID_ALL, FOLDER_ID_ARCHIVE, REAL_FOLDERS} from '@appManagers/constants';
import type {Middleware} from '@helpers/middleware';
import type ListenerSetter from '@helpers/listenerSetter';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import type {LegacyAnimationData} from '@components/vueTabs/legacyAnimation';

export type ChatFoldersPayload = {
  animationData?: LegacyAnimationData,
  filters: MaybePromise<MyDialogFilter[]>
};

export type ChatFoldersManagers = {
  filtersStorage: {
    getDialogFilters: () => MaybePromise<MyDialogFilter[]>,
    getSuggestedDialogsFilters: () => MaybePromise<DialogFilterSuggested[]>,
    createDialogFilter: (filter: MyDialogFilter, prepend?: boolean) => MaybePromise<unknown>,
    updateDialogFiltersOrder: (order: number[]) => MaybePromise<unknown>
  },
  dialogsStorage: {
    getFolderDialogs: (filterId: number) => MaybePromise<Array<{peerId?: PeerId}>>
  },
  appPeersManager: {
    isAnyGroup: (peerId: PeerId) => MaybePromise<boolean>,
    isBroadcast: (peerId: PeerId) => MaybePromise<boolean>
  },
  apiManager: {
    getLimit: (key: 'folders') => MaybePromise<number>
  }
};

export type ChatFoldersTabBridge = VueTabBridge & {
  container: HTMLElement,
  middleware: Middleware,
  listenerSetter: ListenerSetter,
  managers: ChatFoldersManagers,
  scrollable: {container: HTMLElement}
};

export type ChatFoldersNavigation = {
  openEditFolder: (filter?: MyDialogFilter) => MaybePromise<void>,
  openFolderSettings?: () => MaybePromise<void>
};

export type ChatFoldersSettings = {
  tabsInSidebar: boolean,
  setTabsInSidebar: (value: boolean) => MaybePromise<void>
};

export type FolderSummary = {
  key: LangPackKey,
  args?: FormatterArguments
};

export type ChatFolderItem = {
  filter: MyDialogFilter,
  summary: FolderSummary[]
};

export type SuggestedFolderItem = {
  suggested: DialogFilterSuggested,
  filter: MyDialogFilter,
  summary: FolderSummary[],
  isAdding: boolean
};

export type ChatFoldersSnapshot = {
  folders: ChatFolderItem[],
  suggested: SuggestedFolderItem[],
  isReady: boolean,
  isAdding: boolean,
  tabsInSidebar: boolean,
  canCreateFolder: boolean
};

export type ChatFoldersController = {
  getSnapshot: () => ChatFoldersSnapshot,
  subscribe: (listener: (snapshot: ChatFoldersSnapshot) => void) => () => void,
  load: () => Promise<void>,
  refreshSuggested: () => Promise<void>,
  canCreate: () => Promise<boolean>,
  addSuggested: (filterId: number) => Promise<boolean>,
  updateFilter: (filter: MyDialogFilter) => Promise<void>,
  deleteFilter: (filterId: number) => void,
  updateOrder: (filterIds: number[]) => Promise<void>,
  setTabsInSidebar: (value: boolean) => void,
  dispose: () => void
};

const CATEGORY_SUMMARIES: Array<[keyof DialogFilter.dialogFilter['pFlags'], LangPackKey]> = [
  ['contacts', 'FilterAllContacts'],
  ['non_contacts', 'FilterAllNonContacts'],
  ['groups', 'FilterAllGroups'],
  ['broadcasts', 'FilterAllChannels'],
  ['bots', 'FilterAllBots']
];

function getFilterFlags(filter: MyDialogFilter) {
  return (filter as DialogFilter.dialogFilter).pFlags || {};
}

export function createEmptyFolder(): MyDialogFilter {
  return {
    _    : 'dialogFilter',
    id   : 0,
    title: {_: 'textWithEntities', text: '', entities: []},
    pFlags: {},
    pinned_peers: [],
    include_peers: [],
    exclude_peers: [],
    pinnedPeerIds: [],
    includePeerIds: [],
    excludePeerIds: []
  };
}

export function getFolderSummary(filter: MyDialogFilter, counts?: {chats: number, channels: number, groups: number}) {
  if(filter.id === FOLDER_ID_ALL) return [];

  const flags = getFilterFlags(filter);
  const enabled = CATEGORY_SUMMARIES.filter(([flag]) => !!flags[flag]);
  if(enabled.length === 1) {
    return [{key: enabled[0][1]}];
  }

  if(!counts) return [];

  const summary: FolderSummary[] = [];
  if(counts.chats) summary.push({key: 'Chats', args: [counts.chats]});
  if(counts.channels) summary.push({key: 'Channels', args: [counts.channels]});
  if(counts.groups) summary.push({key: 'Groups', args: [counts.groups]});
  return summary;
}

function suggestedFilter(suggested: DialogFilterSuggested) {
  return suggested.filter as MyDialogFilter;
}

function clearSuggestedPeers(filter: MyDialogFilter) {
  const next = copy(filter);
  const dialogFilter = next as DialogFilter.dialogFilter;
  dialogFilter.includePeerIds = [];
  dialogFilter.excludePeerIds = [];
  dialogFilter.pinnedPeerIds = [];
  dialogFilter.include_peers = [];
  dialogFilter.exclude_peers = [];
  dialogFilter.pinned_peers = [];
  return next;
}

export function createChatFoldersController(options: {
  payload: ChatFoldersPayload,
  managers: ChatFoldersManagers,
  tabsInSidebar?: boolean
}): ChatFoldersController {
  const listeners = new Set<(snapshot: ChatFoldersSnapshot) => void>();
  let disposed = false;
  let isReady = false;
  let isAdding = false;
  let tabsInSidebar = options.tabsInSidebar ?? false;
  let canCreateFolder = true;
  let folders: ChatFolderItem[] = [];
  let suggested: SuggestedFolderItem[] = [];

  const getSnapshot = (): ChatFoldersSnapshot => ({
    folders: folders.slice(),
    suggested: suggested.slice(),
    isReady,
    isAdding,
    tabsInSidebar,
    canCreateFolder
  });

  const emit = () => {
    if(disposed) return;
    const snapshot = getSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  };

  const countFolderDialogs = async(filter: MyDialogFilter) => {
    const dialogs = await options.managers.dialogsStorage.getFolderDialogs(filter.id);
    let chats = 0;
    let channels = 0;
    let groups = 0;
    await Promise.all(dialogs.map(async({peerId}) => {
      if(peerId === undefined) return;
      if(await options.managers.appPeersManager.isAnyGroup(peerId)) groups++;
      else if(await options.managers.appPeersManager.isBroadcast(peerId)) channels++;
      else chats++;
    }));
    return {chats, channels, groups};
  };

  const createFolderItem = async(filter: MyDialogFilter): Promise<ChatFolderItem> => {
    const summary = getFolderSummary(filter);
    if(filter.id === FOLDER_ID_ALL) return {filter, summary};
    if(summary.length) return {filter, summary};
    return {filter, summary: getFolderSummary(filter, await countFolderDialogs(filter))};
  };

  const createSuggestedItem = async(nextSuggested: DialogFilterSuggested): Promise<SuggestedFolderItem> => ({
    suggested: nextSuggested,
    filter: suggestedFilter(nextSuggested),
    summary: getFolderSummary(suggestedFilter(nextSuggested)),
    isAdding: false
  });

  const updateCanCreate = async() => {
    const [limit, filters] = await Promise.all([
      options.managers.apiManager.getLimit('folders'),
      options.managers.filtersStorage.getDialogFilters()
    ]);
    canCreateFolder = filters.filter((filter) => !REAL_FOLDERS.has(filter.id)).length < limit;
    emit();
    return canCreateFolder;
  };

  return {
    getSnapshot,
    subscribe(listener) {
      listeners.add(listener);
      listener(getSnapshot());
      return () => listeners.delete(listener);
    },
    async load() {
      const filters = await options.payload.filters;
      if(disposed) return;
      folders = (await Promise.all(filters.filter((filter) => filter.id !== FOLDER_ID_ARCHIVE).map(createFolderItem)));
      isReady = true;
      emit();
      await Promise.all([updateCanCreate(), this.refreshSuggested()]);
    },
    async refreshSuggested() {
      const nextSuggested = await options.managers.filtersStorage.getSuggestedDialogsFilters();
      if(disposed) return;
      suggested = await Promise.all(nextSuggested.map(createSuggestedItem));
      emit();
    },
    async canCreate() {
      return updateCanCreate();
    },
    async addSuggested(filterId) {
      if(isAdding || !(await updateCanCreate())) return false;
      const item = suggested.find(({filter}) => filter.id === filterId);
      if(!item) return false;

      isAdding = true;
      item.isAdding = true;
      emit();
      try {
        await options.managers.filtersStorage.createDialogFilter(clearSuggestedPeers(item.filter), true);
        suggested = suggested.filter((current) => current !== item);
        await updateCanCreate();
        emit();
        return true;
      } finally {
        isAdding = false;
        item.isAdding = false;
        emit();
      }
    },
    async updateFilter(filter) {
      const item = folders.find(({filter: current}) => current.id === filter.id);
      if(!item) return;
      const next = await createFolderItem(filter);
      item.filter = next.filter;
      item.summary = next.summary;
      emit();
    },
    deleteFilter(filterId) {
      folders = folders.filter(({filter}) => filter.id !== filterId);
      emit();
    },
    async updateOrder(filterIds) {
      const order = filterIds.filter((filterId) => folders.some(({filter}) => filter.id === filterId));
      await options.managers.filtersStorage.updateDialogFiltersOrder(order);
      const byId = new Map(folders.map((item) => [item.filter.id, item]));
      folders = order.map((filterId) => byId.get(filterId)).filter((item): item is ChatFolderItem => !!item);
      emit();
    },
    setTabsInSidebar(value) {
      tabsInSidebar = value;
      emit();
    },
    dispose() {
      disposed = true;
      listeners.clear();
    }
  };
}
