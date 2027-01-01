import {AppManager} from '@appManagers/manager';
import {SETTINGS_INIT} from '@/backends/shared/localSettings/defaults';
import copy from '@helpers/object/copy';
import globalRootScope from '@lib/rootScope';
import {getUgramPolicy} from '@/backends/shared/features/registry';
import {getNextUgramLocalFilterId, isUgramLocalFilterId, markUgramLocalFilter} from '@/backends/shared/features/localFilters';
import {snapshotMessage} from '@/backends/shared/features/messageHistory';
import {isRecordExpired} from '@/host/retention';
import LocalVault from '@/ugram/storage/localVault';
import {getUgramUxPreset} from '@/host/ux/presets';
import {
    clearCachedPeerMessages,
    countCachedPeerMessages,
    deleteCachedPeerMessagesByMids,
    setProtectedHistoryPeers
} from '@/ugram/storage/localCacheHydrator';
export default class AppUgramManager extends AppManager {
    constructor() {
        super(...arguments);
        this.settings = SETTINGS_INIT.ugram;
        this.policy = getUgramPolicy(this.settings);
        this.uxPreset = getUgramUxPreset(this.settings);
        this.uxPolicy = this.uxPreset.policy;
        this.messageHistoryIndex = new Map();
        this.peerMessageHistoryKeys = new Map();
        this.messageHistoryLoaded = false;
        this.messageHistoryLoadPromise = undefined;
        this.keepFullHistoryPeers = new Set();
        this.keepFullHistoryLoaded = false;
        this.keepFullHistoryLoadPromise = undefined;
        this.recordSeq = 0;
    }
    after() {
        this.vault = new LocalVault(this.getAccountNumber(), 'records');
        const applySettings = (settings) => {
            this.setSettings(settings?.ugram ?? SETTINGS_INIT.ugram);
        };
        if(this.appStateManager?.state?.settings) {
            applySettings(this.appStateManager.state.settings);
        }
        this.appStateManager?.getState?.().then((state) => {
            applySettings(state?.settings);
        });
        const onSettingsUpdated = ({settings}) => {
            applySettings(settings);
        };
        globalRootScope.addEventListener('settings_updated', onSettingsUpdated);
        if(this.rootScope && this.rootScope !== globalRootScope) {
            this.rootScope.addEventListener('settings_updated', onSettingsUpdated);
        }
        this.pruneExpiredRecords().catch(() => { });
        this.ensureKeepFullHistoryLoaded().catch(() => { });
    }
    normalizeSettings(settings) {
        var _a, _b;
        const initial = SETTINGS_INIT.ugram;
        return {
            ghostMode: Object.assign(Object.assign({}, initial.ghostMode), settings === null || settings === void 0 ? void 0 : settings.ghostMode),
            history: Object.assign(Object.assign({}, initial.history), settings === null || settings === void 0 ? void 0 : settings.history),
            filters: Object.assign(Object.assign(Object.assign({}, initial.filters), settings === null || settings === void 0 ? void 0 : settings.filters), {rules: (_b = (_a = settings === null || settings === void 0 ? void 0 : settings.filters) === null || _a === void 0 ? void 0 : _a.rules) !== null && _b !== void 0 ? _b : initial.filters.rules}),
            appearance: Object.assign(Object.assign({}, initial.appearance), settings === null || settings === void 0 ? void 0 : settings.appearance),
            messageTools: Object.assign(Object.assign({}, initial.messageTools), settings === null || settings === void 0 ? void 0 : settings.messageTools),
            ux: Object.assign(Object.assign({}, initial.ux), settings === null || settings === void 0 ? void 0 : settings.ux)
        };
    }
    setSettings(settings) {
        this.settings = this.normalizeSettings(settings);
        this.policy = getUgramPolicy(this.settings);
        this.uxPreset = getUgramUxPreset(this.settings);
        this.uxPolicy = this.uxPreset.policy;
    }
    getSettings() {
        return this.settings;
    }
    getUXState() {
        return {
            preset: this.uxPreset,
            policy: this.uxPolicy
        };
    }
    getUXPreset() {
        return this.uxPreset;
    }
    getUXPolicy() {
        return this.uxPolicy;
    }
    shouldSuppressReadReceipts() {
        return !!this.policy.suppressReadReceipts;
    }
    shouldSuppressReadMetrics() {
        return !!this.policy.suppressReadMetrics;
    }
    shouldSuppressMessageViews() {
        return !!this.policy.suppressMessageViews;
    }
    shouldSuppressStoryViews() {
        return !!this.policy.suppressStoryViews;
    }
    shouldSuppressTyping(action) {
        return !!this.policy.suppressTyping && (action === null || action === void 0 ? void 0 : action._) !== 'sendMessageCancelAction';
    }
    shouldSuppressOnline() {
        return !!this.policy.suppressOnline;
    }
    shouldKeepDeletedMessages() {
        return !!this.settings.history.keepDeletedMessages;
    }
    shouldKeepEditHistory() {
        return !!this.settings.history.keepEditHistory;
    }
    isLocalFiltersEnabled() {
        return !!this.settings.filters.enabled;
    }
    isLocalDialogFilterId(id) {
        return isUgramLocalFilterId(id);
    }
    async getLocalDialogFilters() {
        const records = await this.getRecords();
        return records
            .filter((record) => record.type === 'filterRule')
            .map((record) => markUgramLocalFilter(copy(record.payload)))
            .sort((a, b) => { var _a, _b; return ((_a = a.localId) !== null && _a !== void 0 ? _a : a.id) - ((_b = b.localId) !== null && _b !== void 0 ? _b : b.id); });
    }
    async createLocalDialogFilter(filter, prepend) {
        const filters = await this.getLocalDialogFilters();
        const next = markUgramLocalFilter(copy(filter));
        next.id = getNextUgramLocalFilterId(filters);
        next.localId = prepend ? 0 : next.id;
        await this.saveRecord({
            id: `filterRule:${next.id}`,
            type: 'filterRule',
            payload: next
        });
        return next;
    }
    async updateLocalDialogFilter(filter, remove = false) {
        if(remove) {
            await this.deleteRecord(`filterRule:${filter.id}`);
            return filter;
        }
        const next = markUgramLocalFilter(copy(filter));
        await this.saveRecord({
            id: `filterRule:${next.id}`,
            type: 'filterRule',
            payload: next
        });
        return next;
    }
    async updateLocalDialogFiltersOrder(combinedOrder) {
        const orderById = new Map(combinedOrder.map((id, idx) => [id, idx]));
        const filters = await this.getLocalDialogFilters();
        await Promise.all(filters.map((filter) => {
            var _a, _b;
            filter.localId = (_b = (_a = orderById.get(filter.id)) !== null && _a !== void 0 ? _a : filter.localId) !== null && _b !== void 0 ? _b : filter.id;
            return this.updateLocalDialogFilter(filter);
        }));
    }
    recordMessageEdit(peerId, mid, before, after) {
        if(!this.shouldKeepEditHistory()) {
            return Promise.resolve();
        }
        return this.saveRecord({
            id: `messageEdit:${peerId}:${mid}:${Date.now()}:${++this.recordSeq}`,
            type: 'messageEdit',
            payload: {
                peerId,
                mid,
                before: snapshotMessage(before),
                after: snapshotMessage(after)
            }
        }).then((saved) => {
            this.rootScope?.dispatchEvent?.('ugram_history_updated', {peerId});
            return saved;
        });
    }
    recordMessageDeletions(peerId, messages) {
        if(!this.shouldKeepDeletedMessages() || !messages.length) {
            return Promise.resolve();
        }
        return Promise.all(messages.map(({mid, message}) => {
            return this.saveRecord({
                id: `messageDeletion:${peerId}:${mid}:${Date.now()}:${++this.recordSeq}`,
                type: 'messageDeletion',
                payload: {
                    peerId,
                    mid,
                    message: snapshotMessage(message)
                }
            });
        })).then(() => {
            this.rootScope?.dispatchEvent?.('ugram_history_updated', {peerId});
        });
    }
    getRecord(id) {
        return this.vault.get(id);
    }
    async getRecords() {
        const records = await this.vault.getAll();
        return Object.values(records).filter(Boolean);
    }
    getMessageHistoryKey(peerId, mid) {
        return `${peerId}:${mid}`;
    }
    getRecordMessageKey(record) {
        const payload = record.payload;
        return (payload === null || payload === void 0 ? void 0 : payload.peerId) !== undefined && payload.mid !== undefined ?
            this.getMessageHistoryKey(payload.peerId, payload.mid) :
            undefined;
    }
    addRecordToIndexes(record) {
        if(record.type !== 'messageEdit' && record.type !== 'messageDeletion') {
            return;
        }
        const key = this.getRecordMessageKey(record);
        if(!key) {
            return;
        }
        const records = this.messageHistoryIndex.get(key) ?? [];
        const existingIdx = records.findIndex((item) => item.id === record.id);
        if(existingIdx !== -1) {
            records[existingIdx] = record;
        } else {
            records.push(record);
        }
        records.sort((a, b) => a.createdAt - b.createdAt);
        this.messageHistoryIndex.set(key, records);
        const peerKey = String(record.payload.peerId);
        let peerKeys = this.peerMessageHistoryKeys.get(peerKey);
        if(!peerKeys) {
            peerKeys = new Set();
            this.peerMessageHistoryKeys.set(peerKey, peerKeys);
        }
        peerKeys.add(key);
    }
    removeRecordFromIndexes(id) {
        for(const [key, records] of this.messageHistoryIndex) {
            const idx = records.findIndex((item) => item.id === id);
            if(idx === -1) {
                continue;
            }
            const removed = records[idx];
            records.splice(idx, 1);
            if(!records.length) {
                this.messageHistoryIndex.delete(key);
                const peerKey = removed?.payload?.peerId !== undefined ? String(removed.payload.peerId) : key.split(':')[0];
                const peerKeys = this.peerMessageHistoryKeys.get(peerKey);
                if(peerKeys) {
                    peerKeys.delete(key);
                    if(!peerKeys.size) {
                        this.peerMessageHistoryKeys.delete(peerKey);
                    }
                }
            }
            return;
        }
    }
    async ensureMessageHistoryIndex() {
        if(this.messageHistoryLoaded) {
            return;
        }
        if(this.messageHistoryLoadPromise) {
            return this.messageHistoryLoadPromise;
        }
        this.messageHistoryLoadPromise = this.getRecords().then((records) => {
            for(const record of records) {
                this.addRecordToIndexes(record);
            }
            this.messageHistoryLoaded = true;
        }).finally(() => {
            this.messageHistoryLoadPromise = undefined;
        });
        return this.messageHistoryLoadPromise;
    }
    async getMessageHistory(peerId, mid) {
        await this.ensureMessageHistoryIndex();
        return this.messageHistoryIndex.get(this.getMessageHistoryKey(peerId, mid)) ?? [];
    }
    async getMessageHistorySummary(peerId, mid) {
        const records = await this.getMessageHistory(peerId, mid);
        return {
            edits: records.filter((record) => record.type === 'messageEdit').length,
            deletions: records.filter((record) => record.type === 'messageDeletion').length
        };
    }
    async getPeerHistorySummaryMap(peerId) {
        await this.ensureMessageHistoryIndex();
        const peerKeys = this.peerMessageHistoryKeys.get(String(peerId));
        if(!peerKeys || !peerKeys.size) {
            return {};
        }
        const prefix = `${peerId}:`;
        const summaryMap = {};
        for(const key of peerKeys) {
            const records = this.messageHistoryIndex.get(key);
            if(!records || !records.length) {
                continue;
            }
            let edits = 0;
            let deletions = 0;
            for(const record of records) {
                if(record.type === 'messageEdit') {
                    ++edits;
                } else if(record.type === 'messageDeletion') {
                    ++deletions;
                }
            }
            if(edits || deletions) {
                const mid = key.startsWith(prefix) ? key.slice(prefix.length) : key.split(':')[1];
                summaryMap[mid] = {edits, deletions};
            }
        }
        return summaryMap;
    }
    async hasMessageHistory(peerId, mid) {
        const summary = await this.getMessageHistorySummary(peerId, mid);
        return !!(summary.edits || summary.deletions);
    }
    async getPreservedMessage(peerId, mid) {
        const records = await this.getMessageHistory(peerId, mid);
        const deletion = [...records].reverse().find((record) => record.type === 'messageDeletion');
        return deletion?.payload?.message ? copy(deletion.payload.message) : undefined;
    }
    async getPreservedMessages(peerId) {
        await this.ensureMessageHistoryIndex();
        const messages = [];
        for(const [key, records] of this.messageHistoryIndex) {
            if(!key.startsWith(`${peerId}:`)) {
                continue;
            }
            const deletion = [...records].reverse().find((record) => record.type === 'messageDeletion');
            const message = deletion?.payload?.message;
            if(message) {
                messages.push(copy(message));
            }
        }
        messages.sort((a, b) => (b.mid ?? 0) - (a.mid ?? 0));
        return messages;
    }
    async ensureKeepFullHistoryLoaded() {
        if(this.keepFullHistoryLoaded) {
            return this.keepFullHistoryPeers;
        }
        if(this.keepFullHistoryLoadPromise) {
            return this.keepFullHistoryLoadPromise;
        }
        this.keepFullHistoryLoadPromise = (async() => {
            try {
                const record = await this.getRecord('keepFullHistoryPeers');
                const peerIds = Array.isArray(record?.payload?.peerIds) ? record.payload.peerIds : [];
                this.keepFullHistoryPeers = new Set(
                    peerIds.filter((id) => id !== undefined && id !== null).map((id) => String(id))
                );
                await setProtectedHistoryPeers({
                    accountNumber: this.getAccountNumber?.() ?? 1,
                    peerIds: Array.from(this.keepFullHistoryPeers)
                });
            } catch(_err) {
                // Ignore if vault is unavailable in partial test fixtures
            } finally {
                this.keepFullHistoryLoaded = true;
                this.keepFullHistoryLoadPromise = undefined;
            }
            return this.keepFullHistoryPeers;
        })();
        return this.keepFullHistoryLoadPromise;
    }
    async getKeepFullHistoryPeers() {
        await this.ensureKeepFullHistoryLoaded();
        return Array.from(this.keepFullHistoryPeers);
    }
    async isKeepFullChatHistory(peerId) {
        if(peerId === undefined || peerId === null) {
            return false;
        }
        await this.ensureKeepFullHistoryLoaded();
        return this.keepFullHistoryPeers.has(String(peerId));
    }
    async setKeepFullChatHistory(peerId, enabled) {
        if(peerId === undefined || peerId === null) {
            return false;
        }
        const normalized = Boolean(enabled);
        await this.ensureKeepFullHistoryLoaded();
        const peerKey = String(peerId);
        if(normalized) {
            this.keepFullHistoryPeers.add(peerKey);
        } else {
            this.keepFullHistoryPeers.delete(peerKey);
        }
        const peerIds = Array.from(this.keepFullHistoryPeers);
        await this.saveRecord({
            id: 'keepFullHistoryPeers',
            type: 'keepFullHistory',
            payload: {peerIds}
        });
        await setProtectedHistoryPeers({
            accountNumber: this.getAccountNumber?.() ?? 1,
            peerIds
        });
        this.rootScope?.dispatchEvent?.('ugram_history_updated', {peerId});
        return normalized;
    }
    async collectPeerHistoryRecords(peerId, recordType, mids) {
        await this.ensureMessageHistoryIndex();
        const peerKey = String(peerId);
        const midSet = mids !== undefined && mids !== null ?
            new Set((Array.isArray(mids) ? mids : [mids]).map((mid) => String(mid))) :
            null;
        const idsToDelete = [];
        const matchedMids = new Set();
        const peerKeys = this.peerMessageHistoryKeys.get(peerKey);

        if(peerKeys && peerKeys.size) {
            const prefix = `${peerKey}:`;
            for(const key of [...peerKeys]) {
                const midStr = key.startsWith(prefix) ? key.slice(prefix.length) : key.split(':')[1];
                if(midSet && !midSet.has(midStr)) {
                    continue;
                }
                const records = this.messageHistoryIndex.get(key);
                if(!records || !records.length) {
                    continue;
                }
                for(const record of records) {
                    if(record.type === recordType) {
                        idsToDelete.push(record.id);
                        const numMid = Number(record.payload?.mid ?? midStr);
                        matchedMids.add(Number.isFinite(numMid) ? numMid : midStr);
                    }
                }
            }
        } else {
            const allRecords = await this.getRecords();
            for(const record of allRecords) {
                if(record.type !== recordType || String(record.payload?.peerId) !== peerKey) {
                    continue;
                }
                const midStr = String(record.payload?.mid);
                if(midSet && !midSet.has(midStr)) {
                    continue;
                }
                idsToDelete.push(record.id);
                const numMid = Number(record.payload?.mid);
                matchedMids.add(Number.isFinite(numMid) ? numMid : midStr);
            }
        }
        return {idsToDelete, matchedMids, midSet};
    }
    async clearMessageEdits(peerId, mids) {
        if(Array.isArray(mids) && !mids.length) {
            return 0;
        }
        const {idsToDelete} = await this.collectPeerHistoryRecords(peerId, 'messageEdit', mids);
        if(idsToDelete.length) {
            await Promise.all(idsToDelete.map((id) => this.deleteRecord(id)));
        }
        this.rootScope?.dispatchEvent?.('ugram_history_updated', {peerId});
        return idsToDelete.length;
    }
    async clearMessageDeletions(peerId, mids) {
        if(Array.isArray(mids) && !mids.length) {
            return 0;
        }
        const {idsToDelete, matchedMids, midSet} = await this.collectPeerHistoryRecords(peerId, 'messageDeletion', mids);

        if(idsToDelete.length) {
            await Promise.all(idsToDelete.map((id) => this.deleteRecord(id)));
        }

        const midsToPurge = matchedMids.size ?
            [...matchedMids] :
            (midSet ? [...midSet].map((m) => (Number.isFinite(Number(m)) ? Number(m) : m)) : []);

        if(midsToPurge.length && this.appMessagesManager) {
            try {
                const storage = this.appMessagesManager.getHistoryMessagesStorage?.(peerId);
                if(storage) {
                    for(const mid of midsToPurge) {
                        this.appMessagesManager.deleteMessageFromStorage?.(storage, mid);
                    }
                }
                const historyStorage = this.appMessagesManager.getHistoryStorage?.(peerId);
                if(historyStorage?.history?.delete) {
                    for(const mid of midsToPurge) {
                        historyStorage.history.delete(mid);
                    }
                }
                const peerThreads = this.appMessagesManager.threadsStorage?.[peerId];
                if(peerThreads) {
                    for(const threadId of Object.keys(peerThreads)) {
                        const threadHistory = this.appMessagesManager.getHistoryStorage?.(peerId, +threadId);
                        if(threadHistory?.history?.delete) {
                            for(const mid of midsToPurge) {
                                threadHistory.history.delete(mid);
                            }
                        }
                    }
                }
            } catch(_err) {}
        }

        if(midsToPurge.length) {
            await deleteCachedPeerMessagesByMids({
                accountNumber: this.getAccountNumber?.() ?? 1,
                peerId,
                mids: midsToPurge
            });
        }

        this.rootScope?.dispatchEvent?.('ugram_history_updated', {peerId});
        return idsToDelete.length;
    }
    async clearPeerCachedMessages(peerId) {
        if(peerId === undefined || peerId === null) {
            return 0;
        }
        const removed = await clearCachedPeerMessages({
            accountNumber: this.getAccountNumber?.() ?? 1,
            peerId
        });
        this.rootScope?.dispatchEvent?.('ugram_history_updated', {peerId});
        return removed;
    }
    async clearAllPeerSavedHistory(peerId) {
        const deletedMessages = await this.clearMessageDeletions(peerId);
        const editedMessages = await this.clearMessageEdits(peerId);
        const savedMessages = await this.clearPeerCachedMessages(peerId);
        return {
            deletedMessages,
            editedMessages,
            savedMessages
        };
    }
    async getPeerHistoryStats(peerId) {
        if(peerId === undefined || peerId === null) {
            return {
                savedMessages: 0,
                deletedMessages: 0,
                editedMessages: 0,
                keepFullHistory: false
            };
        }
        const [savedMessages, summaryMap, keepFullHistory] = await Promise.all([
            countCachedPeerMessages({
                accountNumber: this.getAccountNumber?.() ?? 1,
                peerId
            }),
            this.getPeerHistorySummaryMap(peerId),
            this.isKeepFullChatHistory(peerId)
        ]);
        let deletedMessages = 0;
        let editedMessages = 0;
        for(const entry of Object.values(summaryMap)) {
            if(entry?.deletions > 0) {
                ++deletedMessages;
            }
            if(entry?.edits > 0) {
                ++editedMessages;
            }
        }
        return {
            savedMessages,
            deletedMessages,
            editedMessages,
            keepFullHistory
        };
    }
    getForwardMode() {
        return this.settings.messageTools.forwardMode;
    }
    usesLocalTranslation() {
        return this.settings.messageTools.translationProvider === 'local';
    }
    async pruneExpiredRecords() {
        const days = this.settings.history.retentionDays;
        if(days <= 0) {
            return 0;
        }
        const records = await this.getRecords();
        const expired = records.filter((record) => ((record.type === 'messageEdit' || record.type === 'messageDeletion') &&
            isRecordExpired(record.createdAt, days)));
        await Promise.all(expired.map((record) => this.deleteRecord(record.id)));
        if(expired.length) {
            this.messageHistoryLoaded = false;
            this.messageHistoryIndex.clear();
            this.peerMessageHistoryKeys.clear();
        }
        return expired.length;
    }
    async saveRecord(record) {
        var _a, _b;
        const now = Date.now();
        const existing = await this.getRecord(record.id);
        const next = Object.assign(Object.assign(Object.assign({}, existing), record), {createdAt: (_b = (_a = existing === null || existing === void 0 ? void 0 : existing.createdAt) !== null && _a !== void 0 ? _a : record.createdAt) !== null && _b !== void 0 ? _b : now, updatedAt: now});
        await this.vault.set(next.id, next);
        this.addRecordToIndexes(next);
        return next;
    }
    deleteRecord(id) {
        this.removeRecordFromIndexes(id);
        return this.vault.delete(id);
    }
    clearRecords() {
        this.messageHistoryIndex.clear();
        this.peerMessageHistoryKeys.clear();
        this.messageHistoryLoaded = false;
        this.messageHistoryLoadPromise = undefined;
        this.keepFullHistoryPeers.clear();
        this.keepFullHistoryLoaded = false;
        this.keepFullHistoryLoadPromise = undefined;
        setProtectedHistoryPeers({
            accountNumber: this.getAccountNumber?.() ?? 1,
            peerIds: []
        }).catch(() => {});
        return this.vault.clear().then((result) => {
            this.rootScope?.dispatchEvent?.('ugram_history_cleared');
            return result;
        });
    }
}
