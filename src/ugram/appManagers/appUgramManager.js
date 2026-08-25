import {AppManager} from '@appManagers/manager';
import {SETTINGS_INIT} from '@config/state';
import copy from '@helpers/object/copy';
import {getUgramPolicy} from '@/ugram/features/registry';
import {getNextUgramLocalFilterId, isUgramLocalFilterId, markUgramLocalFilter} from '@/ugram/features/localFilters';
import {isRecordExpired} from '@/ugram/features/retention';
import LocalVault from '@/ugram/storage/localVault';
import {getUgramUxPolicy, getUgramUxPreset} from '@/ugram/ux';
export default class AppUgramManager extends AppManager {
    constructor() {
        super(...arguments);
        this.settings = SETTINGS_INIT.ugram;
        this.policy = getUgramPolicy(this.settings);
        this.uxPreset = getUgramUxPreset(this.settings);
        this.uxPolicy = getUgramUxPolicy(this.settings);
        this.messageHistoryIndex = new Map();
        this.messageHistoryLoaded = false;
    }
    after() {
        this.vault = new LocalVault(this.getAccountNumber(), 'records');
        this.appStateManager.getState().then((state) => {
            var _a, _b;
            this.setSettings((_b = (_a = state.settings) === null || _a === void 0 ? void 0 : _a.ugram) !== null && _b !== void 0 ? _b : SETTINGS_INIT.ugram);
        });
        this.rootScope.addEventListener('settings_updated', ({settings}) => {
            var _a;
            this.setSettings((_a = settings.ugram) !== null && _a !== void 0 ? _a : SETTINGS_INIT.ugram);
        });
        this.pruneExpiredRecords().catch(() => { });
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
        this.uxPolicy = getUgramUxPolicy(this.settings);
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
            id: `messageEdit:${peerId}:${mid}:${Date.now()}`,
            type: 'messageEdit',
            payload: {
                peerId,
                mid,
                before: copy(before),
                after: copy(after)
            }
        });
    }
    recordMessageDeletions(peerId, messages) {
        if(!this.shouldKeepDeletedMessages() || !messages.length) {
            return Promise.resolve();
        }
        return Promise.all(messages.map(({mid, message}) => {
            return this.saveRecord({
                id: `messageDeletion:${peerId}:${mid}:${Date.now()}`,
                type: 'messageDeletion',
                payload: {
                    peerId,
                    mid,
                    message: copy(message)
                }
            });
        })).then(() => { });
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
        var _a;
        if(record.type !== 'messageEdit' && record.type !== 'messageDeletion') {
            return;
        }
        const key = this.getRecordMessageKey(record);
        if(!key) {
            return;
        }
        const records = (_a = this.messageHistoryIndex.get(key)) !== null && _a !== void 0 ? _a : [];
        records.push(record);
        records.sort((a, b) => a.createdAt - b.createdAt);
        this.messageHistoryIndex.set(key, records);
    }
    async ensureMessageHistoryIndex() {
        if(this.messageHistoryLoaded) {
            return;
        }
        this.messageHistoryLoaded = true;
        this.messageHistoryIndex.clear();
        for(const record of await this.getRecords()) {
            this.addRecordToIndexes(record);
        }
    }
    async getMessageHistory(peerId, mid) {
        var _a;
        await this.ensureMessageHistoryIndex();
        return (_a = this.messageHistoryIndex.get(this.getMessageHistoryKey(peerId, mid))) !== null && _a !== void 0 ? _a : [];
    }
    async getMessageHistorySummary(peerId, mid) {
        const records = await this.getMessageHistory(peerId, mid);
        return {
            edits: records.filter((record) => record.type === 'messageEdit').length,
            deletions: records.filter((record) => record.type === 'messageDeletion').length
        };
    }
    async hasMessageHistory(peerId, mid) {
        const summary = await this.getMessageHistorySummary(peerId, mid);
        return !!(summary.edits || summary.deletions);
    }
    async getPreservedMessages(peerId) {
        var _a;
        await this.ensureMessageHistoryIndex();
        const messages = [];
        for(const [key, records] of this.messageHistoryIndex) {
            if(!key.startsWith(`${peerId}:`)) {
                continue;
            }
            const deletion = [...records].reverse().find((record) => record.type === 'messageDeletion');
            const message = (_a = deletion === null || deletion === void 0 ? void 0 : deletion.payload) === null || _a === void 0 ? void 0 : _a.message;
            if(message) {
                messages.push(message);
            }
        }
        return messages;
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
        return this.vault.delete(id);
    }
    clearRecords() {
        this.messageHistoryIndex.clear();
        this.messageHistoryLoaded = false;
        return this.vault.clear();
    }
}
