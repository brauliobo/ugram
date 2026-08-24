import {AppManager} from '@appManagers/manager';
import {SETTINGS_INIT, UgramSettings} from '@config/state';
import type {MyDialogFilter} from '@lib/storages/filters';
import type {Message, SendMessageAction} from '@layer';
import copy from '@helpers/object/copy';
import {getUgramPolicy} from '@/ugram/features/registry';
import type {UgramPolicy} from '@/ugram/features/types';
import {getNextUgramLocalFilterId, isUgramLocalFilterId, markUgramLocalFilter} from '@/ugram/features/localFilters';
import {isRecordExpired} from '@/ugram/features/retention';
import LocalVault from '@/ugram/storage/localVault';
import {getUgramUxPolicy, getUgramUxPreset} from '@/ugram/ux';
import type {UgramUxPolicy, UgramUxPreset} from '@/ugram/ux';

export type UgramVaultRecord = {
  id:        string,
  type:      'messageSnapshot' | 'messageEdit' | 'messageDeletion' | 'filterRule' | 'translation' | 'savedMusic' | 'note',
  payload:   unknown,
  createdAt: number,
  updatedAt: number
};

type UgramVault = Record<string, UgramVaultRecord>;

export type UgramMessageHistorySummary = {
  edits:     number,
  deletions: number
};

export default class AppUgramManager extends AppManager {
  private vault: LocalVault<UgramVault>;
  private settings: UgramSettings = SETTINGS_INIT.ugram;
  private policy: UgramPolicy = getUgramPolicy(this.settings);
  private uxPreset: UgramUxPreset = getUgramUxPreset(this.settings);
  private uxPolicy: UgramUxPolicy = getUgramUxPolicy(this.settings);
  private messageHistoryIndex = new Map<string, UgramVaultRecord[]>();
  private messageHistoryLoaded = false;

  protected after() {
    this.vault = new LocalVault<UgramVault>(this.getAccountNumber(), 'records');

    this.appStateManager.getState().then((state) => {
      this.setSettings(state.settings?.ugram ?? SETTINGS_INIT.ugram);
    });

    this.rootScope.addEventListener('settings_updated', ({settings}) => {
      this.setSettings(settings.ugram ?? SETTINGS_INIT.ugram);
    });

    this.pruneExpiredRecords().catch(() => {});
  }

  private normalizeSettings(settings?: Partial<UgramSettings>): UgramSettings {
    const initial = SETTINGS_INIT.ugram;

    return {
      ghostMode:  {...initial.ghostMode, ...settings?.ghostMode},
      history:    {...initial.history, ...settings?.history},
      filters:      {...initial.filters, ...settings?.filters, rules: settings?.filters?.rules ?? initial.filters.rules},
      appearance:   {...initial.appearance, ...settings?.appearance},
      messageTools: {...initial.messageTools, ...settings?.messageTools},
      ux:           {...initial.ux, ...settings?.ux}
    };
  }

  private setSettings(settings: Partial<UgramSettings>) {
    this.settings = this.normalizeSettings(settings);
    this.policy = getUgramPolicy(this.settings);
    this.uxPreset = getUgramUxPreset(this.settings);
    this.uxPolicy = getUgramUxPolicy(this.settings);
  }

  public getSettings() {
    return this.settings;
  }

  public getUXState() {
    return {
      preset: this.uxPreset,
      policy: this.uxPolicy
    };
  }

  public getUXPreset() {
    return this.uxPreset;
  }

  public getUXPolicy() {
    return this.uxPolicy;
  }

  public shouldSuppressReadReceipts() {
    return !!this.policy.suppressReadReceipts;
  }

  public shouldSuppressReadMetrics() {
    return !!this.policy.suppressReadMetrics;
  }

  public shouldSuppressMessageViews() {
    return !!this.policy.suppressMessageViews;
  }

  public shouldSuppressStoryViews() {
    return !!this.policy.suppressStoryViews;
  }

  public shouldSuppressTyping(action?: SendMessageAction) {
    return !!this.policy.suppressTyping && action?._ !== 'sendMessageCancelAction';
  }

  public shouldSuppressOnline() {
    return !!this.policy.suppressOnline;
  }

  public shouldKeepDeletedMessages() {
    return !!this.settings.history.keepDeletedMessages;
  }

  public shouldKeepEditHistory() {
    return !!this.settings.history.keepEditHistory;
  }

  public isLocalFiltersEnabled() {
    return !!this.settings.filters.enabled;
  }

  public isLocalDialogFilterId(id: number) {
    return isUgramLocalFilterId(id);
  }

  public async getLocalDialogFilters() {
    const records = await this.getRecords();

    return records
    .filter((record) => record.type === 'filterRule')
    .map((record) => markUgramLocalFilter(copy(record.payload as MyDialogFilter)))
    .sort((a, b) => (a.localId ?? a.id) - (b.localId ?? b.id));
  }

  public async createLocalDialogFilter(filter: MyDialogFilter, prepend?: boolean) {
    const filters = await this.getLocalDialogFilters();
    const next = markUgramLocalFilter(copy(filter));
    next.id = getNextUgramLocalFilterId(filters);
    (next as any).localId = prepend ? 0 : next.id;

    await this.saveRecord({
      id:      `filterRule:${next.id}`,
      type:    'filterRule',
      payload: next
    });

    return next;
  }

  public async updateLocalDialogFilter(filter: MyDialogFilter, remove = false) {
    if(remove) {
      await this.deleteRecord(`filterRule:${filter.id}`);
      return filter;
    }

    const next = markUgramLocalFilter(copy(filter));
    await this.saveRecord({
      id:      `filterRule:${next.id}`,
      type:    'filterRule',
      payload: next
    });

    return next;
  }

  public async updateLocalDialogFiltersOrder(order: number[]) {
    const orderById = new Map(order.map((id, idx) => [id, idx]));
    const filters = await this.getLocalDialogFilters();

    await Promise.all(filters.map((filter) => {
      (filter as any).localId = orderById.get(filter.id) ?? filter.localId ?? filter.id;

      return this.updateLocalDialogFilter(filter);
    }));
  }

  public recordMessageEdit(peerId: PeerId, mid: number, before: Message, after: Message) {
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
        after:  copy(after)
      }
    });
  }

  public recordMessageDeletions(peerId: PeerId, messages: Array<{mid: number, message: Message}>) {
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
    })).then(() => {});
  }

  public getRecord(id: string) {
    return this.vault.get(id);
  }

  public async getRecords() {
    const records = await this.vault.getAll();

    return Object.values(records).filter(Boolean) as UgramVaultRecord[];
  }

  private getMessageHistoryKey(peerId: PeerId, mid: number) {
    return `${peerId}:${mid}`;
  }

  private getRecordMessageKey(record: UgramVaultRecord) {
    const payload = record.payload as {peerId?: PeerId, mid?: number};

    return payload?.peerId !== undefined && payload.mid !== undefined ?
      this.getMessageHistoryKey(payload.peerId, payload.mid) :
      undefined;
  }

  private addRecordToIndexes(record: UgramVaultRecord) {
    if(record.type !== 'messageEdit' && record.type !== 'messageDeletion') {
      return;
    }

    const key = this.getRecordMessageKey(record);
    if(!key) {
      return;
    }

    const records = this.messageHistoryIndex.get(key) ?? [];
    records.push(record);
    records.sort((a, b) => a.createdAt - b.createdAt);
    this.messageHistoryIndex.set(key, records);
  }

  private async ensureMessageHistoryIndex() {
    if(this.messageHistoryLoaded) {
      return;
    }

    this.messageHistoryLoaded = true;
    this.messageHistoryIndex.clear();

    for(const record of await this.getRecords()) {
      this.addRecordToIndexes(record);
    }
  }

  public async getMessageHistory(peerId: PeerId, mid: number) {
    await this.ensureMessageHistoryIndex();

    return this.messageHistoryIndex.get(this.getMessageHistoryKey(peerId, mid)) ?? [];
  }

  public async getMessageHistorySummary(peerId: PeerId, mid: number): Promise<UgramMessageHistorySummary> {
    const records = await this.getMessageHistory(peerId, mid);

    return {
      edits:     records.filter((record) => record.type === 'messageEdit').length,
      deletions: records.filter((record) => record.type === 'messageDeletion').length
    };
  }

  public async hasMessageHistory(peerId: PeerId, mid: number) {
    const summary = await this.getMessageHistorySummary(peerId, mid);

    return !!(summary.edits || summary.deletions);
  }

  public async getPreservedMessages(peerId: PeerId) {
    await this.ensureMessageHistoryIndex();
    const messages: Message[] = [];

    for(const [key, records] of this.messageHistoryIndex) {
      if(!key.startsWith(`${peerId}:`)) {
        continue;
      }

      const deletion = [...records].reverse().find((record) => record.type === 'messageDeletion');
      const message = (deletion?.payload as {message?: Message} | undefined)?.message;
      if(message) {
        messages.push(message);
      }
    }

    return messages;
  }

  public getForwardMode() {
    return this.settings.messageTools.forwardMode;
  }

  public usesLocalTranslation() {
    return this.settings.messageTools.translationProvider === 'local';
  }

  public async pruneExpiredRecords() {
    const days = this.settings.history.retentionDays;
    if(days <= 0) {
      return 0;
    }

    const records = await this.getRecords();
    const expired = records.filter((record) => (
      (record.type === 'messageEdit' || record.type === 'messageDeletion') &&
      isRecordExpired(record.createdAt, days)
    ));

    await Promise.all(expired.map((record) => this.deleteRecord(record.id)));
    if(expired.length) {
      this.messageHistoryLoaded = false;
      this.messageHistoryIndex.clear();
    }

    return expired.length;
  }

  public async saveRecord(record: Omit<UgramVaultRecord, 'createdAt' | 'updatedAt'> & Partial<Pick<UgramVaultRecord, 'createdAt' | 'updatedAt'>>) {
    const now = Date.now();
    const existing = await this.getRecord(record.id);
    const next: UgramVaultRecord = {
      ...existing,
      ...record,
      createdAt: existing?.createdAt ?? record.createdAt ?? now,
      updatedAt: now
    };

    await this.vault.set(next.id, next);
    this.addRecordToIndexes(next);

    return next;
  }

  public deleteRecord(id: string) {
    return this.vault.delete(id);
  }

  public clearRecords() {
    this.messageHistoryIndex.clear();
    this.messageHistoryLoaded = false;

    return this.vault.clear();
  }
}
