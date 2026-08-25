var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { getFilterGroupsConfig } from '@components/sidebarRight/tabs/adminRecentActions/filters/config';
const fetchLimit = 30;
const adminsFetchLimit = 40;
function peerIdKey(peerId) {
    return String(peerId);
}
function makeSelectedFlags(groups, committed) {
    const allFlags = groups.flatMap((group) => group.items.map((item) => item.pFlag));
    const selectedFlags = {};
    allFlags.forEach((flag) => {
        selectedFlags[flag] = (committed === null || committed === void 0 ? void 0 : committed.flags) ? !!committed.flags[flag] : true;
    });
    return selectedFlags;
}
function toAdminLogFlags(selectedFlags, allFlags) {
    const selected = allFlags.filter((flag) => selectedFlags[flag]);
    if (!selected.length || selected.length === allFlags.length)
        return undefined;
    return Object.fromEntries(selected.map((flag) => [flag, true]));
}
function samePeerIds(first, second) {
    if (first.length !== second.length)
        return false;
    const secondIds = new Set(second.map(peerIdKey));
    return first.every((peerId) => secondIds.has(peerIdKey(peerId)));
}
export function createAdminRecentActionsController(options) {
    const groups = getFilterGroupsConfig({ isBroadcast: options.payload.isBroadcast });
    const allFlags = groups.flatMap((group) => group.items.map((item) => item.pFlag));
    const listeners = new Set();
    let disposed = false;
    let isReady = false;
    let isLoading = false;
    let isLoadingMore = false;
    let isFiltersLoading = false;
    let filtersOpen = false;
    let committedFilters = null;
    let logs = [];
    let admins = [];
    let adminCount = 0;
    let adminsLoaded = false;
    let reachedEnd = false;
    let cachedAreAllExpanded = true;
    let expandedLogIds = new Set();
    let requestId = 0;
    let draft = {
        search: '',
        selectedFlags: makeSelectedFlags(groups),
        selectedAdmins: []
    };
    const areAllExpanded = () => cachedAreAllExpanded && !expandedLogIds.size;
    const getSnapshot = () => ({
        logs: [...logs],
        isReady,
        isLoading,
        isLoadingMore,
        isFiltersLoading,
        filtersOpen,
        committedFilters,
        draft: {
            search: draft.search,
            selectedFlags: Object.assign({}, draft.selectedFlags),
            selectedAdmins: [...draft.selectedAdmins]
        },
        admins: [...admins],
        adminCount,
        reachedEnd,
        areAllExpanded: areAllExpanded(),
        expandedLogIds: [...expandedLogIds]
    });
    const emit = () => {
        if (disposed)
            return;
        const snapshot = getSnapshot();
        listeners.forEach((listener) => listener(snapshot));
    };
    const getCommittedFilters = () => {
        const flags = toAdminLogFlags(draft.selectedFlags, allFlags);
        const selectedAdmins = draft.selectedAdmins;
        const selectedAllAdmins = selectedAdmins.length === admins.length &&
            samePeerIds(selectedAdmins, admins);
        const selectedAdminFilter = selectedAllAdmins ? undefined : [...selectedAdmins];
        if (!draft.search && !flags && !selectedAdminFilter)
            return null;
        return {
            search: draft.search || undefined,
            flags,
            admins: selectedAdminFilter
        };
    };
    const resetDraft = (nextCommittedFilters) => {
        draft = {
            search: (nextCommittedFilters === null || nextCommittedFilters === void 0 ? void 0 : nextCommittedFilters.search) || '',
            selectedFlags: makeSelectedFlags(groups, nextCommittedFilters),
            selectedAdmins: (nextCommittedFilters === null || nextCommittedFilters === void 0 ? void 0 : nextCommittedFilters.admins) ? [...nextCommittedFilters.admins] : [...admins]
        };
    };
    const fetchLogs = (offsetId) => __awaiter(this, void 0, void 0, function* () {
        const result = yield options.managers.appChatsManager.getAdminLogs({
            channelId: options.payload.channelId,
            search: committedFilters === null || committedFilters === void 0 ? void 0 : committedFilters.search,
            admins: committedFilters === null || committedFilters === void 0 ? void 0 : committedFilters.admins,
            flags: committedFilters === null || committedFilters === void 0 ? void 0 : committedFilters.flags,
            limit: fetchLimit,
            offsetId
        });
        return result.items;
    });
    const loadLogs = () => __awaiter(this, void 0, void 0, function* () {
        const currentRequestId = ++requestId;
        isLoading = true;
        isReady = false;
        isLoadingMore = false;
        reachedEnd = false;
        logs = [];
        expandedLogIds = new Set();
        emit();
        try {
            const nextLogs = yield fetchLogs();
            if (disposed || currentRequestId !== requestId)
                return;
            logs = nextLogs;
            isReady = true;
            isLoading = false;
            reachedEnd = nextLogs.length < fetchLimit;
            emit();
        }
        catch (error) {
            if (disposed || currentRequestId !== requestId)
                return;
            isReady = true;
            isLoading = false;
            emit();
            throw error;
        }
    });
    const loadAdmins = () => __awaiter(this, void 0, void 0, function* () {
        var _a;
        if (adminsLoaded || isFiltersLoading)
            return;
        isFiltersLoading = true;
        emit();
        try {
            const result = yield options.managers.appProfileManager.getChannelParticipants({
                id: options.payload.channelId,
                filter: { _: 'channelParticipantsAdmins' },
                offset: 0,
                limit: adminsFetchLimit
            });
            if (disposed)
                return;
            admins = (result.participants || [])
                .filter((participant) => 'user_id' in participant)
                .map((participant) => participant.user_id.toPeerId());
            adminCount = result.count || admins.length;
            adminsLoaded = true;
            if (!committedFilters) {
                draft.selectedAdmins = [...admins];
            }
            else if (!draft.selectedAdmins.length && ((_a = committedFilters.admins) === null || _a === void 0 ? void 0 : _a.length)) {
                draft.selectedAdmins = [...committedFilters.admins];
            }
        }
        finally {
            isFiltersLoading = false;
            emit();
        }
    });
    const controller = {
        getSnapshot,
        getCommittedFilters: () => committedFilters,
        subscribe(listener) {
            listeners.add(listener);
            listener(getSnapshot());
            return () => listeners.delete(listener);
        },
        getFilterGroups: () => groups,
        load() {
            return __awaiter(this, void 0, void 0, function* () {
                if (disposed)
                    return;
                yield loadLogs();
            });
        },
        openFilters() {
            return __awaiter(this, void 0, void 0, function* () {
                if (disposed)
                    return;
                filtersOpen = true;
                emit();
                yield loadAdmins();
                if (disposed)
                    return;
                resetDraft(committedFilters);
                emit();
            });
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
        applyFilters() {
            return __awaiter(this, void 0, void 0, function* () {
                if (disposed)
                    return;
                committedFilters = getCommittedFilters();
                filtersOpen = false;
                yield loadLogs();
            });
        },
        resetFilters() {
            return __awaiter(this, void 0, void 0, function* () {
                if (disposed)
                    return;
                committedFilters = null;
                resetDraft(null);
                filtersOpen = false;
                yield loadLogs();
            });
        },
        commitFilters() {
            committedFilters = getCommittedFilters();
            emit();
            return committedFilters;
        },
        setCommittedFilters(nextFilters) {
            committedFilters = nextFilters || null;
            resetDraft(committedFilters);
            emit();
        },
        toggleLog(log) {
            const key = peerIdKey(log.id);
            if (expandedLogIds.has(key))
                expandedLogIds.delete(key);
            else
                expandedLogIds.add(key);
            if (expandedLogIds.size === logs.length) {
                cachedAreAllExpanded = !cachedAreAllExpanded;
                expandedLogIds = new Set();
            }
            emit();
        },
        toggleAll() {
            cachedAreAllExpanded = !areAllExpanded();
            expandedLogIds = new Set();
            emit();
        },
        isLogExpanded(log) {
            const key = peerIdKey(log.id);
            return cachedAreAllExpanded ? !expandedLogIds.has(key) : expandedLogIds.has(key);
        },
        fetchMore() {
            return __awaiter(this, void 0, void 0, function* () {
                if (disposed || !isReady || isLoading || isLoadingMore || reachedEnd)
                    return;
                const lastLog = logs[logs.length - 1];
                if (!lastLog)
                    return;
                isLoadingMore = true;
                emit();
                try {
                    const nextLogs = yield fetchLogs(lastLog.id);
                    if (disposed)
                        return;
                    if (!nextLogs.length) {
                        reachedEnd = true;
                        return;
                    }
                    const existingIds = new Set(logs.map((log) => peerIdKey(log.id)));
                    logs = [...logs, ...nextLogs.filter((log) => !existingIds.has(peerIdKey(log.id)))];
                    if (nextLogs.length < fetchLimit)
                        reachedEnd = true;
                }
                finally {
                    isLoadingMore = false;
                    emit();
                }
            });
        },
        dispose() {
            disposed = true;
            requestId++;
            listeners.clear();
        }
    };
    return controller;
}
