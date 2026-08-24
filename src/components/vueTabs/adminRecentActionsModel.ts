import type {ChannelAdminLogEventsFilter} from '@layer';
import type {AdminLog, AdminLogFilterFlags} from '@appManagers/appChatsManager';
import type SidebarSlider from '@components/slider';
import {getFilterGroupsConfig, type FilterGroupConfigItem} from '@components/sidebarRight/tabs/adminRecentActions/filters/config';
import type {CommittedFilters} from '@components/sidebarRight/tabs/adminRecentActions/filters/types';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import type {AppManagers} from '@lib/managers';
import type {UiManagers} from '@/vue/adapters/managers';

export type AdminRecentActionsPayload = {
  channelId: ChatId,
  isBroadcast: boolean
};

export type AdminRecentActionsManagers = Pick<UiManagers, 'appChatsManager' | 'appProfileManager'>;

export type AdminRecentActionsTabBridge = VueTabBridge & {
  container: HTMLElement,
  content: HTMLElement,
  scrollable: {
    container: HTMLElement,
    updateThumb: () => void
  },
  slider: SidebarSlider,
  managers: AppManagers
};

export type AdminRecentActionsDraft = {
  search: string,
  selectedFlags: Record<string, boolean>,
  selectedAdmins: PeerId[]
};

export type AdminRecentActionsSnapshot = {
  logs: AdminLog[],
  isReady: boolean,
  isLoading: boolean,
  isLoadingMore: boolean,
  isFiltersLoading: boolean,
  filtersOpen: boolean,
  committedFilters: CommittedFilters | null,
  draft: AdminRecentActionsDraft,
  admins: PeerId[],
  adminCount: number,
  reachedEnd: boolean,
  areAllExpanded: boolean,
  expandedLogIds: string[],
  error?: unknown
};

export type AdminRecentActionsController = {
  getSnapshot: () => AdminRecentActionsSnapshot,
  subscribe: (listener: (snapshot: AdminRecentActionsSnapshot) => void) => () => void,
  getFilterGroups: () => FilterGroupConfigItem[],
  load: () => Promise<void>,
  openFilters: () => Promise<void>,
  closeFilters: () => void,
  setSearch: (value: string) => void,
  toggleFlag: (flag: keyof ChannelAdminLogEventsFilter['pFlags']) => void,
  toggleFlagGroup: (group: FilterGroupConfigItem) => void,
  toggleAllAdmins: () => void,
  toggleAdmin: (peerId: PeerId) => void,
  applyFilters: () => Promise<void>,
  resetFilters: () => Promise<void>,
  toggleLog: (log: AdminLog) => void,
  toggleAll: () => void,
  isLogExpanded: (log: AdminLog) => boolean,
  fetchMore: () => Promise<void>,
  dispose: () => void
};

const fetchLimit = 30;
const adminsFetchLimit = 40;

type FilterFlag = keyof ChannelAdminLogEventsFilter['pFlags'];

function peerIdKey(peerId: PeerId | string | number) {
  return String(peerId);
}

function makeSelectedFlags(groups: FilterGroupConfigItem[], committed?: CommittedFilters | null) {
  const allFlags = groups.flatMap((group) => group.items.map((item) => item.pFlag));
  const selectedFlags: Record<string, boolean> = {};

  allFlags.forEach((flag) => {
    selectedFlags[flag] = committed?.flags ? !!committed.flags[flag] : true;
  });

  return selectedFlags;
}

function toAdminLogFlags(selectedFlags: Record<string, boolean>, allFlags: FilterFlag[]) {
  const selected = allFlags.filter((flag) => selectedFlags[flag]);
  if(!selected.length || selected.length === allFlags.length) return undefined;

  return Object.fromEntries(selected.map((flag) => [flag, true])) as AdminLogFilterFlags;
}

function samePeerIds(first: PeerId[], second: PeerId[]) {
  if(first.length !== second.length) return false;

  const secondIds = new Set(second.map(peerIdKey));
  return first.every((peerId) => secondIds.has(peerIdKey(peerId)));
}

export function createAdminRecentActionsController(options: {
  payload: AdminRecentActionsPayload,
  managers: AdminRecentActionsManagers
}): AdminRecentActionsController {
  const groups = getFilterGroupsConfig({isBroadcast: options.payload.isBroadcast});
  const allFlags = groups.flatMap((group) => group.items.map((item) => item.pFlag)) as FilterFlag[];
  const listeners = new Set<(snapshot: AdminRecentActionsSnapshot) => void>();

  let disposed = false;
  let isReady = false;
  let isLoading = false;
  let isLoadingMore = false;
  let isFiltersLoading = false;
  let filtersOpen = false;
  let committedFilters: CommittedFilters | null = null;
  let logs: AdminLog[] = [];
  let admins: PeerId[] = [];
  let adminCount = 0;
  let adminsLoaded = false;
  let reachedEnd = false;
  let cachedAreAllExpanded = true;
  let expandedLogIds = new Set<string>();
  let requestId = 0;
  let draft: AdminRecentActionsDraft = {
    search: '',
    selectedFlags: makeSelectedFlags(groups),
    selectedAdmins: []
  };

  const areAllExpanded = () => cachedAreAllExpanded && !expandedLogIds.size;

  const getSnapshot = (): AdminRecentActionsSnapshot => ({
    logs: [...logs],
    isReady,
    isLoading,
    isLoadingMore,
    isFiltersLoading,
    filtersOpen,
    committedFilters,
    draft: {
      search: draft.search,
      selectedFlags: {...draft.selectedFlags},
      selectedAdmins: [...draft.selectedAdmins]
    },
    admins: [...admins],
    adminCount,
    reachedEnd,
    areAllExpanded: areAllExpanded(),
    expandedLogIds: [...expandedLogIds]
  });

  const emit = () => {
    if(disposed) return;
    const snapshot = getSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  };

  const getCommittedFilters = (): CommittedFilters | null => {
    const flags = toAdminLogFlags(draft.selectedFlags, allFlags);
    const selectedAdmins = draft.selectedAdmins;
    const selectedAllAdmins = selectedAdmins.length === admins.length &&
      samePeerIds(selectedAdmins, admins);
    const selectedAdminFilter = selectedAllAdmins ? undefined : [...selectedAdmins];

    if(!draft.search && !flags && !selectedAdminFilter) return null;

    return {
      search: draft.search || undefined,
      flags,
      admins: selectedAdminFilter
    };
  };

  const resetDraft = (nextCommittedFilters: CommittedFilters | null) => {
    draft = {
      search: nextCommittedFilters?.search || '',
      selectedFlags: makeSelectedFlags(groups, nextCommittedFilters),
      selectedAdmins: nextCommittedFilters?.admins ? [...nextCommittedFilters.admins] : [...admins]
    };
  };

  const fetchLogs = async(offsetId?: AdminLog['id']) => {
    const result = await options.managers.appChatsManager.getAdminLogs({
      channelId: options.payload.channelId,
      search: committedFilters?.search,
      admins: committedFilters?.admins,
      flags: committedFilters?.flags,
      limit: fetchLimit,
      offsetId
    });

    return result.items;
  };

  const loadLogs = async() => {
    const currentRequestId = ++requestId;
    isLoading = true;
    isReady = false;
    isLoadingMore = false;
    reachedEnd = false;
    logs = [];
    expandedLogIds = new Set<string>();
    emit();

    try {
      const nextLogs = await fetchLogs();
      if(disposed || currentRequestId !== requestId) return;

      logs = nextLogs;
      isReady = true;
      isLoading = false;
      reachedEnd = nextLogs.length < fetchLimit;
      emit();
    } catch(error) {
      if(disposed || currentRequestId !== requestId) return;

      isReady = true;
      isLoading = false;
      emit();
      throw error;
    }
  };

  const loadAdmins = async() => {
    if(adminsLoaded || isFiltersLoading) return;

    isFiltersLoading = true;
    emit();

    try {
      const result = await options.managers.appProfileManager.getChannelParticipants({
        id: options.payload.channelId,
        filter: {_: 'channelParticipantsAdmins'},
        offset: 0,
        limit: adminsFetchLimit
      });

      if(disposed) return;

      admins = (result.participants || [])
      .filter((participant) => 'user_id' in participant)
      .map((participant) => participant.user_id.toPeerId());
      adminCount = result.count || admins.length;
      adminsLoaded = true;

      if(!committedFilters) {
        draft.selectedAdmins = [...admins];
      } else if(!draft.selectedAdmins.length && committedFilters.admins?.length) {
        draft.selectedAdmins = [...committedFilters.admins];
      }
    } finally {
      isFiltersLoading = false;
      emit();
    }
  };

  const controller: AdminRecentActionsController = {
    getSnapshot,
    subscribe(listener) {
      listeners.add(listener);
      listener(getSnapshot());
      return () => listeners.delete(listener);
    },
    getFilterGroups: () => groups,
    async load() {
      if(disposed) return;
      await loadLogs();
    },
    async openFilters() {
      if(disposed) return;
      filtersOpen = true;
      emit();
      await loadAdmins();
      if(disposed) return;
      resetDraft(committedFilters);
      emit();
    },
    closeFilters() {
      filtersOpen = false;
      emit();
    },
    setSearch(value) {
      draft.search = value;
      emit();
    },
    toggleFlag(flag) {
      draft.selectedFlags[flag] = !draft.selectedFlags[flag];
      emit();
    },
    toggleFlagGroup(group) {
      const checkedCount = group.items.filter((item) => draft.selectedFlags[item.pFlag]).length;
      const nextValue = checkedCount !== group.items.length;
      group.items.forEach((item) => {
        draft.selectedFlags[item.pFlag] = nextValue;
      });
      emit();
    },
    toggleAllAdmins() {
      const selectedAll = draft.selectedAdmins.length === admins.length &&
        samePeerIds(draft.selectedAdmins, admins);
      draft.selectedAdmins = selectedAll ? [] : [...admins];
      emit();
    },
    toggleAdmin(peerId) {
      const key = peerIdKey(peerId);
      draft.selectedAdmins = draft.selectedAdmins.some((selected) => peerIdKey(selected) === key) ?
        draft.selectedAdmins.filter((selected) => peerIdKey(selected) !== key) :
        [...draft.selectedAdmins, peerId];
      emit();
    },
    async applyFilters() {
      if(disposed) return;
      committedFilters = getCommittedFilters();
      filtersOpen = false;
      await loadLogs();
    },
    async resetFilters() {
      if(disposed) return;
      committedFilters = null;
      resetDraft(null);
      filtersOpen = false;
      await loadLogs();
    },
    toggleLog(log) {
      const key = peerIdKey(log.id);
      if(expandedLogIds.has(key)) expandedLogIds.delete(key);
      else expandedLogIds.add(key);

      if(expandedLogIds.size === logs.length) {
        cachedAreAllExpanded = !cachedAreAllExpanded;
        expandedLogIds = new Set<string>();
      }

      emit();
    },
    toggleAll() {
      cachedAreAllExpanded = !areAllExpanded();
      expandedLogIds = new Set<string>();
      emit();
    },
    isLogExpanded(log) {
      const key = peerIdKey(log.id);
      return cachedAreAllExpanded ? !expandedLogIds.has(key) : expandedLogIds.has(key);
    },
    async fetchMore() {
      if(disposed || !isReady || isLoading || isLoadingMore || reachedEnd) return;

      const lastLog = logs[logs.length - 1];
      if(!lastLog) return;

      isLoadingMore = true;
      emit();

      try {
        const nextLogs = await fetchLogs(lastLog.id);
        if(disposed) return;

        if(!nextLogs.length) {
          reachedEnd = true;
          return;
        }

        const existingIds = new Set(logs.map((log) => peerIdKey(log.id)));
        logs = [...logs, ...nextLogs.filter((log) => !existingIds.has(peerIdKey(log.id)))];
        if(nextLogs.length < fetchLimit) reachedEnd = true;
      } finally {
        isLoadingMore = false;
        emit();
      }
    },
    dispose() {
      disposed = true;
      requestId++;
      listeners.clear();
    }
  };

  return controller;
}
