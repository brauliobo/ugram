import {describe, expect, it, vi} from 'vitest';
import {nextTick, reactive} from 'vue';
import {mountVueRegion} from '@/vue';

import {createStickersController} from '@components/vueTabs/stickersController';
import {createStickerSetPreviewController} from '@components/vueTabs/stickerSetPreviewController';
import {createStickersAndEmojiController} from '@components/vueTabs/stickersAndEmojiController';
import {createStickerMediaController} from '@components/vueTabs/stickerMediaController';
import StickerMedia from '@components/vueTabs/StickerMedia.vue';
import {mockBackend} from '@/tests/helpers/mockBackend';
import {BACKEND_EVENTS} from '@backend';

function eventSource() {
  const listeners = new Map();
  return {
    addEventListener: vi.fn((name, listener) => {
      const values = listeners.get(name) || new Set();
      values.add(listener);
      listeners.set(name, values);
    }),
    removeEventListener: vi.fn((name, listener) => listeners.get(name)?.delete(listener)),
    emit(name, value) {
      listeners.get(name)?.forEach((listener) => listener(value));
    }
  };
}

const set = (id, installed = false) => ({
  _: 'stickerSet',
  id,
  access_hash: 1,
  title: `Set ${id}`,
  short_name: `set_${id}`,
  count: 1,
  hash: 1,
  installed_date: installed ? 1 : undefined
});
const document = (id) => ({_: 'document', id, attributes: [], pFlags: {}});
const covered = (value) => ({_: 'stickerSetCovered', set: value, pFlags: {}});

describe('sticker settings controllers', () => {
  it('ignores stale catalog searches and tracks installation events', async() => {
    const source = eventSource();
    let resolveFirst;
    const first = new Promise((resolve) => resolveFirst = resolve);
    mockBackend({
      stickers: {
        getFeaturedStickers: vi.fn(() => first),
        searchStickerSets: vi.fn(async() => [covered(set(2))]),
        getStickerSet: vi.fn(async(input) => ({set: set(input.id), documents: [document(Number(input.id) + 100)]})),
        toggleStickerSet: vi.fn(async() => true)
      }
    });
    const controller = createStickersController({eventSource: source});
    const snapshots = [];
    controller.subscribe((snapshot) => snapshots.push(snapshot));
    const initial = controller.load();
    await controller.load('Set');
    resolveFirst([covered(set(1))]);
    await initial;
    expect(controller.getSnapshot().sets.map(({id}) => id)).toEqual([2]);
    source.emit(BACKEND_EVENTS.STICKERS_INSTALLED, set(2, true));
    expect(controller.getSnapshot().installed['2']).toBe(true);
    controller.dispose();
    expect(source.removeEventListener).toHaveBeenCalledTimes(2);
    expect(snapshots.length).toBeGreaterThan(0);
  });

  it('loads, toggles, updates, and disposes the preview through backend contracts', async() => {
    const source = eventSource();
    const previewSet = set(3);
    mockBackend({
      stickers: {
        getStickerSet: vi.fn(async() => ({set: previewSet, documents: [document(103)]})),
        toggleStickerSet: vi.fn(async(value) => {
          value.installed_date = 1;
          source.emit(BACKEND_EVENTS.STICKERS_INSTALLED, value);
          return true;
        })
      }
    });
    const controller = createStickerSetPreviewController({eventSource: source, set: previewSet});
    await controller.load();
    expect(controller.getSnapshot()).toMatchObject({status: 'ready', documents: [{id: 103}]});
    await controller.toggle();
    expect(controller.getSnapshot().set.installed_date).toBe(1);
    controller.dispose();
    expect(source.removeEventListener).toHaveBeenCalledTimes(2);
  });

  it('represents empty and failed catalog and preview loads explicitly', async() => {
    mockBackend({stickers: {getFeaturedStickers: vi.fn(async() => [])}});
    const emptyCatalog = createStickersController({});
    await emptyCatalog.load();
    expect(emptyCatalog.getSnapshot().status).toBe('empty');
    emptyCatalog.dispose();

    const catalogError = new Error('catalog failed');
    mockBackend({stickers: {getFeaturedStickers: vi.fn(async() => { throw catalogError; })}});
    const failedCatalog = createStickersController({});
    await failedCatalog.load();
    expect(failedCatalog.getSnapshot()).toMatchObject({status: 'error'});
    failedCatalog.dispose();

    mockBackend({stickers: {getStickerSet: vi.fn(async() => undefined)}});
    const emptyPreview = createStickerSetPreviewController({set: set(4)});
    await emptyPreview.load();
    expect(emptyPreview.getSnapshot().status).toBe('empty');
    emptyPreview.dispose();

    const previewError = new Error('preview failed');
    mockBackend({stickers: {getStickerSet: vi.fn(async() => { throw previewError; })}});
    const failedPreview = createStickerSetPreviewController({set: set(5)});
    await failedPreview.load();
    expect(failedPreview.getSnapshot()).toMatchObject({status: 'error', error: previewError});
    failedPreview.dispose();
  });

  it('maintains installed ordering and tears down every settings subscription', async() => {
    const source = eventSource();
    const reorderStickerSets = vi.fn(async() => true);
    mockBackend({
      stickers: {
        getAllStickers: vi.fn(async() => ({_: 'messages.allStickers', sets: [set(1, true), set(2, true)]})),
        getMyStickerSets: vi.fn(async() => ({count: 0, sets: []})),
        reorderStickerSets
      },
      reactions: {
        getQuickReaction: vi.fn(async() => ({_: 'availableReaction', static_icon: document(9)}))
      }
    });
    const controller = createStickersAndEmojiController({eventSource: source});
    await controller.load();
    await controller.reorder(['2', '1']);
    expect(controller.getSnapshot().stickerSets.map(({id}) => id)).toEqual([2, 1]);
    expect(reorderStickerSets).toHaveBeenCalledWith(['2', '1']);
    source.emit(BACKEND_EVENTS.STICKERS_DELETED, set(2));
    expect(controller.getSnapshot().stickerSets.map(({id}) => id)).toEqual([1]);
    controller.dispose();
    expect(source.removeEventListener).toHaveBeenCalledTimes(6);
  });

  it('tints an active Lottie player reactively and removes it when disposed', async() => {
    const remove = vi.fn();
    const setColor = vi.fn();
    const loadAnimationWorker = vi.fn(async() => ({remove, setColor}));
    const controller = createStickerMediaController({
      downloadManager: {downloadMedia: vi.fn(async() => new Blob(['animation']))},
      lottieLoader: {loadAnimationWorker},
      textColor: 'folders-sidebar-item-color'
    });
    await controller.loadDocument({...document(5), sticker: 2});
    await controller.mountLottie(globalThis.document.createElement('div'), 36, true, true);
    expect(loadAnimationWorker).toHaveBeenCalledWith(expect.objectContaining({
      textColor: 'folders-sidebar-item-color'
    }));
    controller.setTextColor('folders-sidebar-item-selected-color');
    expect(setColor).toHaveBeenCalledWith('folders-sidebar-item-selected-color', true);
    controller.dispose();
    expect(remove).toHaveBeenCalledOnce();
  });

  it('reconfigures same-document Lottie playback without duplicate players', async() => {
    let activePlayers = 0;
    const pause = vi.fn();
    const play = vi.fn();
    const onPlaybackParamsMutated = vi.fn();
    const remove = vi.fn(() => activePlayers--);
    const player = {pause, play, remove, onPlaybackParamsMutated};
    const loadAnimationWorker = vi.fn(async() => {
      activePlayers++;
      return player;
    });
    const controller = createStickerMediaController({
      downloadManager: {downloadMedia: vi.fn(async() => new Blob(['animation']))},
      lottieLoader: {loadAnimationWorker}
    });
    await controller.loadDocument({...document(7), sticker: 2});
    await controller.mountLottie(globalThis.document.createElement('div'), 36, true, true);

    controller.setPlayback(false, false);
    expect(player).toMatchObject({autoplay: false, loop: false, _autoplay: false, _loop: false});
    expect(pause).toHaveBeenCalledOnce();
    controller.setPlayback(true, true);
    expect(player).toMatchObject({autoplay: true, loop: true, _autoplay: true, _loop: true});
    expect(play).toHaveBeenCalledTimes(2);
    expect(onPlaybackParamsMutated).toHaveBeenCalledTimes(3);
    expect(loadAnimationWorker).toHaveBeenCalledOnce();
    expect(activePlayers).toBe(1);

    controller.dispose();
    expect(remove).toHaveBeenCalledOnce();
    expect(activePlayers).toBe(0);
  });

  it('forwards reactive text color changes through StickerMedia and preserves cleanup', async() => {
    const dispose = vi.fn();
    const setTextColor = vi.fn();
    const setPlayback = vi.fn();
    const unsubscribe = vi.fn();
    const controllerFactory = vi.fn((options) => ({
      dispose,
      getSnapshot: () => ({status: 'loading'}),
      loadDocument: vi.fn(),
      setPlayback,
      setTextColor,
      subscribe: () => unsubscribe
    }));
    const props = reactive({
      controllerFactory,
      document: document(6),
      autoplay: true,
      loop: true,
      textColor: 'folders-sidebar-item-color'
    });
    const host = globalThis.document.createElement('div');
    const mount = mountVueRegion({component: StickerMedia, target: host, props});

    expect(controllerFactory).toHaveBeenCalledWith(expect.objectContaining({
      textColor: 'folders-sidebar-item-color'
    }));
    props.textColor = 'folders-sidebar-item-selected-color';
    await nextTick();
    expect(setTextColor).toHaveBeenCalledWith('folders-sidebar-item-selected-color');
    props.autoplay = false;
    props.loop = false;
    await nextTick();
    expect(setPlayback).toHaveBeenLastCalledWith(false, false);
    props.autoplay = true;
    props.loop = true;
    await nextTick();
    expect(setPlayback).toHaveBeenLastCalledWith(true, true);

    mount.unmount();
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(dispose).toHaveBeenCalledOnce();
  });

  it('keeps previous sticker media mounted during async replacement and skips same-id re-pass reloads', async() => {
    let resolveSecond;
    const downloadMediaURL = vi.fn()
      .mockResolvedValueOnce('blob:first')
      .mockImplementationOnce(() => new Promise((resolve) => resolveSecond = resolve));
    const controller = createStickerMediaController({
      downloadManager: {downloadMediaURL}
    });

    await controller.loadDocument(document(11));
    expect(controller.getSnapshot()).toMatchObject({status: 'ready', kind: 'image', url: 'blob:first'});

    await controller.loadDocument(document(11));
    expect(downloadMediaURL).toHaveBeenCalledTimes(1);

    const pendingSwap = controller.loadDocument(document(12));
    expect(controller.getSnapshot()).toMatchObject({status: 'ready', kind: 'image', url: 'blob:first'});
    resolveSecond('blob:second');
    await pendingSwap;
    expect(controller.getSnapshot()).toMatchObject({status: 'ready', kind: 'image', url: 'blob:second'});
    controller.dispose();

    const loadDocument = vi.fn();
    const controllerFactory = vi.fn(() => ({
      dispose: vi.fn(),
      getSnapshot: () => ({status: 'loading'}),
      loadDocument,
      subscribe: () => vi.fn()
    }));
    const props = reactive({
      controllerFactory,
      document: document(20)
    });
    const host = globalThis.document.createElement('div');
    const mount = mountVueRegion({component: StickerMedia, target: host, props});
    expect(loadDocument).toHaveBeenCalledTimes(1);

    props.document = document(20);
    await nextTick();
    expect(loadDocument).toHaveBeenCalledTimes(1);

    props.document = document(21);
    await nextTick();
    expect(loadDocument).toHaveBeenCalledTimes(2);
    mount.unmount();
  });
});
