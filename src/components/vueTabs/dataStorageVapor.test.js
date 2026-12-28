import {afterEach, describe, expect, it, vi} from 'vitest';
import {nextTick} from 'vue';
import {mountVueRegion, VueRegionMode} from '@/vue';
import {SETTINGS_INIT} from '@config/state';
import DataStorageTab from '@components/vueTabs/DataStorageTab.vue';

vi.mock('vue', () => import('vue/dist/vue.runtime-with-vapor.esm-browser.js'));
vi.mock('@components/confirmationPopup', () => ({default: vi.fn(async() => true)}));
vi.mock('@lib/apiManagerProxy', () => ({default: {clearCacheStoragesByNames: vi.fn(async() => {})}}));

const mounted = [];

function createSettingsAdapter() {
  const settings = structuredClone(SETTINGS_INIT);
  const listeners = new Set();
  const notify = () => listeners.forEach(listener => listener({settings: structuredClone(settings)}));
  return {
    getSnapshot: () => structuredClone(settings),
    async set(key, value) {
      settings[key] = structuredClone(value);
      notify();
    },
    async setPath(path, value) {
      let target = settings;
      for(const key of path.slice(0, -1))
        target = target[key];
      target[path.at(-1)] = structuredClone(value);
      notify();
    },
    subscribe(listener, lifecycle) {
      listeners.add(listener);
      lifecycle.onDispose(() => listeners.delete(listener));
      return () => listeners.delete(listener);
    }
  };
}

function createI18nAdapter() {
  return {
    getSnapshot: () => ({isRTL: false}),
    subscribe: () => () => {},
    t: (key, args = []) => `${key}${args.length ? ` ${args.join(', ')}` : ''}`
  };
}

function createQuotaController() {
  const state = {
    cachedFilesSizes: {
      status: 'ready',
      value: {
        totalSize: 100,
        collectedSizeByTypes: {images: 10, videos: 20, stickers: 30, other: 40}
      }
    },
    cachedVideoStreamChunksSize: {status: 'ready', value: 50}
  };
  const controller = {
    clearAllCachedData: vi.fn(async() => {}),
    clearCachedFiles: vi.fn(async() => {}),
    clearCachedVideoStreamChunks: vi.fn(async() => {}),
    dispose: vi.fn(),
    load: vi.fn(async() => {}),
    subscribe: vi.fn(listener => {
      listener(state);
      return () => {};
    })
  };
  return controller;
}

function mount(component, props) {
  const target = document.createElement('div');
  document.body.append(target);
  const handle = mountVueRegion({component, mode: VueRegionMode.PURE_VAPOR, props, target});
  mounted.push({handle, target});
  return target;
}

afterEach(() => {
  mounted.splice(0).forEach(({handle, target}) => {
    handle.unmount();
    target.remove();
  });
  vi.restoreAllMocks();
});

describe('Data and Storage Vapor runtime', () => {
  it('navigates, updates settings, clears cache and disposes through one native tree', async() => {
    const openAutoDownload = vi.fn();
    const quotaController = createQuotaController();
    const target = mount(DataStorageTab, {
      tab: {},
      openAutoDownload,
      settingsAdapter: createSettingsAdapter(),
      i18nAdapter: createI18nAdapter(),
      storageQuotaController: quotaController,
      confirmReset: async() => true,
      confirmClear: async() => true
    });
    await nextTick();

    const photos = target.querySelector('[data-testid="data-storage-photos"]');
    photos.click();
    expect(openAutoDownload).toHaveBeenCalledWith('photo');

    const enabled = target.querySelector('[data-testid="data-storage-auto-download-toggle"]');
    enabled.click();
    await nextTick();
    photos.click();
    expect(openAutoDownload).toHaveBeenCalledOnce();

    target.querySelector('[data-testid="data-storage-reset"]').click();
    await vi.waitFor(() => expect(enabled.checked).toBe(true));

    target.querySelector('[data-testid="storage-quota-clear-files"]').click();
    await nextTick();
    expect(quotaController.clearCachedFiles).toHaveBeenCalledOnce();
    expect(quotaController.load).toHaveBeenCalledOnce();

    mounted[0].handle.unmount();
    expect(quotaController.dispose).toHaveBeenCalledOnce();
    mounted.length = 0;
    target.remove();
  });

  it('persists local message history toggles, retention days, and clears preserved history', async() => {
    const settingsAdapter = createSettingsAdapter();
    const ugramManager = {clearRecords: vi.fn(async() => {})};
    const target = mount(DataStorageTab, {
      tab: {},
      openAutoDownload: vi.fn(),
      settingsAdapter,
      i18nAdapter: createI18nAdapter(),
      ugramManager,
      storageQuotaController: createQuotaController()
    });
    await nextTick();

    const keepDeleted = target.querySelector('[data-testid="ugram-history-keep-deleted"]');
    const keepEdits = target.querySelector('[data-testid="ugram-history-keep-edits"]');
    expect(keepDeleted.checked).toBe(true);
    expect(keepEdits.checked).toBe(true);
    expect(settingsAdapter.getSnapshot().ugram.history.retentionDays).toBe(90);

    keepDeleted.click();
    keepEdits.click();
    await nextTick();
    expect(settingsAdapter.getSnapshot().ugram.history.keepDeletedMessages).toBe(false);
    expect(settingsAdapter.getSnapshot().ugram.history.keepEditHistory).toBe(false);

    target.querySelector('[data-testid="ugram-history-retention-unlimited"]').click();
    await nextTick();
    expect(settingsAdapter.getSnapshot().ugram.history.retentionDays).toBe(0);

    target.querySelector('[data-testid="ugram-history-retention-30"]').click();
    await nextTick();
    expect(settingsAdapter.getSnapshot().ugram.history.retentionDays).toBe(30);

    target.querySelector('[data-testid="ugram-history-clear"]').click();
    await nextTick();
    expect(ugramManager.clearRecords).toHaveBeenCalledOnce();
  });
});
