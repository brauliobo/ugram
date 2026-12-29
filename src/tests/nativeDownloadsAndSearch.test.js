import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {nextTick} from 'vue';
import '@helpers/peerIdPolyfill';

vi.hoisted(() => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({
    matches: false,
    media: '',
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {}
  })));
  vi.stubGlobal('ResizeObserver', class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  vi.stubGlobal('IntersectionObserver', class IntersectionObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  });
});

vi.mock('@lib/langPack', () => {
  const I18n = {
    format: (key) => key,
    getIsRTL: () => false,
    getSnapshot: () => ({isRTL: false}),
    subscribe: () => () => {}
  };
  const i18n = (key) => {
    const span = document.createElement('span');
    span.className = 'i18n';
    span.textContent = key;
    return span;
  };
  return {default: I18n, I18n, i18n};
});

import {mountVueRegion, VueRegionMode} from '@/vue';
import downloadsRegistry, {createDownloadsRegistry, DOWNLOAD_STATUS} from '@lib/downloadsRegistry';
import {
  createDownloadsModel,
  getNativeDownloadsApi
} from '@components/vueTabs/downloadsModel';
import DownloadsTab from '@components/vueTabs/DownloadsTab.vue';
import {
  filterSearchDownloads,
  renderSearchDownloadsList
} from '@components/sidebarLeft/parts/search';

describe('Wave A2: Native Downloads Registry, Model, Vapor UI & Global Search Tab', () => {
  let prevElectronHelpers;

  beforeEach(() => {
    prevElectronHelpers = window.electronHelpers;
    delete window.electronHelpers;
    downloadsRegistry.clear();
    document.body.replaceChildren();
  });

  afterEach(() => {
    if(prevElectronHelpers === undefined) {
      delete window.electronHelpers;
    } else {
      window.electronHelpers = prevElectronHelpers;
    }
    downloadsRegistry.clear();
    document.body.replaceChildren();
  });

  it('persists local filePath in downloadsRegistry and reconciles native download events by displayName', () => {
    const registry = createDownloadsRegistry({maxSize: 10});

    registry.start({
      id: 'disc:invoice-1',
      fileName: 'cache_invoice_1',
      displayName: 'Invoice_2026.pdf',
      mimeType: 'application/pdf',
      size: 4096,
      peerId: 1001,
      mid: 55
    });

    // Electron will-download completion matches existing entry by displayName and attaches filePath
    const synced = registry.syncNativeDownload({
      id: 'native-1',
      fileName: 'Invoice_2026.pdf',
      displayName: 'Invoice_2026.pdf',
      filePath: '/Users/alice/Downloads/Invoice_2026.pdf',
      totalBytes: 4096,
      receivedBytes: 4096,
      state: 'completed',
      status: 'completed'
    });

    expect(synced).toMatchObject({
      id: 'disc:invoice-1',
      displayName: 'Invoice_2026.pdf',
      filePath: '/Users/alice/Downloads/Invoice_2026.pdf',
      peerId: 1001,
      mid: 55,
      status: DOWNLOAD_STATUS.COMPLETED
    });
    expect(registry.getSnapshot().totalCount).toBe(1);

    // Standalone native download creates its own entry
    const standalone = registry.syncNativeDownload({
      id: 'native-2',
      fileName: 'Archive.zip',
      displayName: 'Archive.zip',
      filePath: '/Users/alice/Downloads/Archive.zip',
      size: 8192,
      status: 'completed'
    });
    expect(standalone).toMatchObject({
      id: 'native-2',
      filePath: '/Users/alice/Downloads/Archive.zip',
      status: DOWNLOAD_STATUS.COMPLETED
    });
    expect(registry.getSnapshot().totalCount).toBe(2);

    // Rejects DOM-clobbered electronHelpers
    const forgedEl = document.createElement('div');
    expect(getNativeDownloadsApi({electronHelpers: {downloads: forgedEl}})).toBeNull();
  });

  it('mounts DownloadsTab.vue in Electron mode with Downloads Folder bar, Change Folder, Open, and Show in Folder', async() => {
    const registry = createDownloadsRegistry({maxSize: 10});
    registry.start({
      id: 'dl-1',
      fileName: 'spec.pdf',
      displayName: 'Architecture Spec.pdf',
      filePath: '/home/ugram/Downloads/Architecture Spec.pdf',
      size: 5120,
      peerId: 2002,
      mid: 77
    });
    registry.complete('dl-1', {
      size: 5120,
      filePath: '/home/ugram/Downloads/Architecture Spec.pdf'
    });

    const nativeApi = {
      getDownloadsDir: vi.fn(async() => ({downloadsDir: '/home/ugram/Downloads'})),
      chooseDownloadsDir: vi.fn(async() => ({
        ok: true,
        canceled: false,
        downloadsDir: '/home/ugram/Media'
      })),
      openFile: vi.fn(async() => ({ok: true})),
      showInFolder: vi.fn(async() => ({ok: true}))
    };
    window.electronHelpers = {downloads: nativeApi};

    const openMessage = vi.fn();
    const mountHost = document.createElement('div');
    document.body.append(mountHost);

    const handle = mountVueRegion({
      component: DownloadsTab,
      target: mountHost,
      mode: VueRegionMode.PURE_VAPOR,
      props: {
        registry,
        navigation: {openMessage}
      }
    });

    await nextTick();
    await Promise.resolve();
    await nextTick();

    const folderBar = mountHost.querySelector('[data-testid="downloads-folder-bar"]');
    expect(folderBar).not.toBeNull();
    expect(mountHost.querySelector('[data-testid="downloads-folder-path"]')?.textContent?.trim()).toBe('/home/ugram/Downloads');

    // Click Change Folder
    mountHost.querySelector('[data-testid="downloads-change-folder"]')?.click();
    await Promise.resolve();
    await nextTick();
    expect(nativeApi.chooseDownloadsDir).toHaveBeenCalledTimes(1);
    expect(mountHost.querySelector('[data-testid="downloads-folder-path"]')?.textContent?.trim()).toBe('/home/ugram/Media');

    // Click Open & Show in Folder on completed row
    mountHost.querySelector('[data-testid="downloads-open-btn"]')?.click();
    await Promise.resolve();
    expect(nativeApi.openFile).toHaveBeenCalledWith('/home/ugram/Downloads/Architecture Spec.pdf');

    mountHost.querySelector('[data-testid="downloads-show-in-folder-btn"]')?.click();
    await Promise.resolve();
    expect(nativeApi.showInFolder).toHaveBeenCalledWith('/home/ugram/Downloads/Architecture Spec.pdf');

    handle.unmount();
  });

  it('gracefully hides folder bar in web mode and falls back Open/Show in Folder to chat/download fallback', async() => {
    const registry = createDownloadsRegistry({maxSize: 10});
    registry.start({
      id: 'web-dl-1',
      fileName: 'photo.jpg',
      displayName: 'Vacation.jpg',
      size: 1024,
      peerId: 3003,
      mid: 91
    });
    registry.complete('web-dl-1', {size: 1024});

    const openMessage = vi.fn();
    const mountHost = document.createElement('div');
    document.body.append(mountHost);

    const handle = mountVueRegion({
      component: DownloadsTab,
      target: mountHost,
      mode: VueRegionMode.PURE_VAPOR,
      props: {
        registry,
        navigation: {openMessage}
      }
    });

    await nextTick();

    expect(mountHost.querySelector('[data-testid="downloads-folder-bar"]')).toBeNull();

    // Clicking Open & Show in Folder gracefully falls back to openMessage in web mode
    mountHost.querySelector('[data-testid="downloads-open-btn"]')?.click();
    await Promise.resolve();
    expect(openMessage).toHaveBeenCalledWith({peerId: 3003, lastMsgId: 91});

    mountHost.querySelector('[data-testid="downloads-show-in-folder-btn"]')?.click();
    await Promise.resolve();
    expect(openMessage).toHaveBeenCalledTimes(2);

    handle.unmount();
  });

  it('downloadsModel subscribes to native progress/completion events and cleans up on dispose', () => {
    const registry = createDownloadsRegistry({maxSize: 10});
    let onProgressCb;
    let onCompletedCb;
    const unsubProgress = vi.fn();
    const unsubCompleted = vi.fn();

    const model = createDownloadsModel({
      registry,
      nativeApi: {
        getDownloadsDir: vi.fn(async() => ({downloadsDir: '/tmp/dl'})),
        openFile: vi.fn(async() => ({ok: true})),
        onProgress: vi.fn((cb) => {
          onProgressCb = cb;
          return unsubProgress;
        }),
        onCompleted: vi.fn((cb) => {
          onCompletedCb = cb;
          return unsubCompleted;
        })
      }
    });

    onProgressCb({
      id: 'native-stream-1',
      fileName: 'clip.mp4',
      filePath: '/tmp/dl/clip.mp4',
      receivedBytes: 250,
      totalBytes: 1000,
      status: 'downloading'
    });
    expect(model.getSnapshot().counts.active).toBe(1);

    onCompletedCb({
      id: 'native-stream-1',
      fileName: 'clip.mp4',
      filePath: '/tmp/dl/clip.mp4',
      receivedBytes: 1000,
      totalBytes: 1000,
      status: 'completed'
    });
    expect(model.getSnapshot().counts.completed).toBe(1);
    expect(model.getSnapshot().items[0].filePath).toBe('/tmp/dl/clip.mp4');

    model.dispose();
    expect(unsubProgress).toHaveBeenCalledTimes(1);
    expect(unsubCompleted).toHaveBeenCalledTimes(1);
  });

  it('filters and renders Global Search Downloads tab items with click-to-open, show-in-folder, and show-in-chat', () => {
    const registry = createDownloadsRegistry({maxSize: 10});
    registry.start({
      id: 's-1',
      fileName: 'budget.xlsx',
      displayName: 'Q4 Budget.xlsx',
      filePath: '/home/ugram/Downloads/Q4 Budget.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      size: 2048,
      peerId: 4004,
      mid: 120
    });
    registry.complete('s-1', {size: 2048, filePath: '/home/ugram/Downloads/Q4 Budget.xlsx'});

    registry.start({
      id: 's-2',
      fileName: 'song.mp3',
      displayName: 'Track 01.mp3',
      filePath: '/home/ugram/Downloads/Track 01.mp3',
      mimeType: 'audio/mpeg',
      size: 4096,
      peerId: 5005,
      mid: 240
    });
    registry.complete('s-2', {size: 4096, filePath: '/home/ugram/Downloads/Track 01.mp3'});

    const filtered = filterSearchDownloads(registry.getSnapshot().items, {query: 'budget'});
    expect(filtered.map((item) => item.id)).toEqual(['s-1']);

    const peerFiltered = filterSearchDownloads(registry.getSnapshot().items, {peerId: 5005});
    expect(peerFiltered.map((item) => item.id)).toEqual(['s-2']);

    const container = document.createElement('div');
    const onOpen = vi.fn();
    const onShowInFolder = vi.fn();
    const onShowInChat = vi.fn();

    const renderedCount = renderSearchDownloadsList({
      container,
      items: filtered,
      onOpen,
      onShowInFolder,
      onShowInChat
    });

    expect(renderedCount).toBe(1);
    const row = container.querySelector('[data-testid="search-download-item-s-1"]');
    expect(row).not.toBeNull();
    expect(row.querySelector('.row-title')?.textContent).toBe('Q4 Budget.xlsx');

    // Click row -> click-to-open
    row.click();
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({id: 's-1'}));

    // Click Show in folder -> calls handler without double-firing row click
    row.querySelector('[data-testid="search-download-show-in-folder"]')?.click();
    expect(onShowInFolder).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledTimes(1);

    // Click Show in chat -> calls handler without double-firing row click
    row.querySelector('[data-testid="search-download-show-in-chat"]')?.click();
    expect(onShowInChat).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
