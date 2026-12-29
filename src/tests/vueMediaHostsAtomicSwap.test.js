import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {nextTick, reactive} from 'vue';
import {getMiddleware} from '@helpers/middleware';

const wrapTopicIconMock = vi.hoisted(() => {
  if(typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
    window.matchMedia = () => ({
      matches: false,
      media: '',
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false
    });
  }
  return vi.fn();
});
const wrapFolderTitleMock = vi.hoisted(() => vi.fn());
const wrapStickerMock = vi.hoisted(() => vi.fn());
const wrapPhotoMock = vi.hoisted(() => vi.fn());
const wrapVideoMock = vi.hoisted(() => vi.fn());
const avatarNewMock = vi.hoisted(() => vi.fn());
const wrapPhotoToAvatarMock = vi.hoisted(() => vi.fn());
const lottieLoadAssetMock = vi.hoisted(() => vi.fn());

vi.mock('@components/wrappers/messageActionTextNewUnsafe', () => ({
  wrapTopicIcon: (...args) => wrapTopicIconMock(...args)
}));
vi.mock('@components/wrappers/folderTitle', () => ({
  default: (...args) => wrapFolderTitleMock(...args)
}));
vi.mock('@components/wrappers/sticker', () => ({
  default: (...args) => wrapStickerMock(...args)
}));
vi.mock('@components/wrappers/photo', () => ({
  default: (...args) => wrapPhotoMock(...args)
}));
vi.mock('@components/wrappers/video', () => ({
  default: (...args) => wrapVideoMock(...args)
}));
vi.mock('@components/avatarNew', () => ({
  avatarNew: (...args) => avatarNewMock(...args),
  wrapPhotoToAvatar: (...args) => wrapPhotoToAvatarMock(...args)
}));
vi.mock('@lib/lottie/lottieLoader', () => ({
  default: {
    loadAnimationAsAsset: (...args) => lottieLoadAssetMock(...args)
  }
}));
vi.mock('@components/icon', () => ({
  getIconContent: (name) => `icon:${name}`
}));
vi.mock('@components/toast', () => ({
  toastNew: vi.fn()
}));
vi.mock('@lib/langPack', () => ({
  default: {
    format: (key) => key,
    getSnapshot: () => ({isRTL: false}),
    subscribe: () => () => {}
  }
}));
vi.mock('@components/vueTabs/PrivacyTab.vue', () => ({
  default: {
    name: 'PrivacyTabStub',
    props: ['tab', 'tabId', 'managers'],
    setup: () => () => null
  }
}));

import {mountVue} from '@/vue';
import SelectedEffect from '@components/chat/SelectedEffect.vue';
import SelectedEffectHost from '@components/popups/aiEditorPopup/SelectedEffectHost.vue';
import TopicIcon from '@components/TopicIcon.vue';
import FolderTitle from '@/vue/folders/FolderTitle.vue';
import StarGiftSticker from '@components/stargifts/StarGiftSticker.vue';
import ProfileDetailViewer from '@components/mediaViewer/ProfileDetailViewer.vue';
import PrivacyProfilePhotoTab from '@components/vueTabs/PrivacyProfilePhotoTab.vue';
import AlbumThumbs from '@components/mediaViewer/AlbumThumbs.vue';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return {promise, resolve, reject};
}

async function flush() {
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
  await nextTick();
}

function mountReactive(component, initialProps) {
  const props = reactive(initialProps);
  const host = document.createElement('div');
  document.body.append(host);
  const handle = mountVue({component, target: host, props});
  return {handle, host, props};
}

describe('Vue media hosts atomic swap & lifecycle', () => {
  beforeEach(() => {
    document.body.replaceChildren();
    vi.clearAllMocks();
  });

  afterEach(() => {
    document.body.replaceChildren();
  });

  it('SelectedEffect keeps old DOM and middleware alive until replacement resolves', async() => {
    const firstGate = deferred();
    const secondGate = deferred();
    const cleaned = [];
    const renderer = vi.fn(async(effect, middleware) => {
      middleware.onClean(() => cleaned.push(effect));
      if(effect === 'e1') await firstGate.promise;
      if(effect === 'e2') await secondGate.promise;
      const node = document.createElement('span');
      node.textContent = effect;
      return node;
    });

    const mounted = mountReactive(SelectedEffect, {initialEffect: 'e1', renderer});
    await flush();
    firstGate.resolve();
    await flush();

    expect(mounted.host.querySelector('.btn-send-effect-container')?.textContent).toBe('e1');
    expect(cleaned).toEqual([]);

    mounted.handle.instance.setEffect('e2');
    await flush();
    // Old DOM and middleware must still be live while e2 is loading
    expect(mounted.host.querySelector('.btn-send-effect-container')?.textContent).toBe('e1');
    expect(cleaned).toEqual([]);

    secondGate.resolve();
    await flush();
    expect(mounted.host.querySelector('.btn-send-effect-container')?.textContent).toBe('e2');
    expect(cleaned).toEqual(['e1']);

    mounted.handle.unmount();
    expect(cleaned).toEqual(['e1', 'e2']);
  });

  it('SelectedEffectHost keeps old DOM and middleware alive until replacement resolves', async() => {
    const secondGate = deferred();
    const cleaned = [];
    const renderer = vi.fn(async(effect, middleware) => {
      middleware.onClean(() => cleaned.push(effect));
      if(effect === 'e2') await secondGate.promise;
      const node = document.createElement('span');
      node.textContent = effect;
      return node;
    });

    const mounted = mountReactive(SelectedEffectHost, {
      controller: {managers: {}},
      effect: 'e1',
      renderer
    });
    await flush();
    expect(mounted.host.querySelector('.btn-send-effect-container')?.textContent).toBe('e1');

    mounted.props.effect = 'e2';
    await flush();
    expect(mounted.host.querySelector('.btn-send-effect-container')?.textContent).toBe('e1');
    expect(cleaned).toEqual([]);

    secondGate.resolve();
    await flush();
    expect(mounted.host.querySelector('.btn-send-effect-container')?.textContent).toBe('e2');
    expect(cleaned).toEqual(['e1']);

    mounted.handle.unmount();
    expect(cleaned).toEqual(['e1', 'e2']);
  });

  it('TopicIcon keeps old icon and middleware alive until next icon resolves', async() => {
    const secondGate = deferred();
    const cleaned = [];
    wrapTopicIconMock.mockImplementation(async({topic, middleware}) => {
      middleware.onClean(() => cleaned.push(topic.id));
      if(topic.id === 2) await secondGate.promise;
      const span = document.createElement('span');
      span.textContent = `topic-${topic.id}`;
      return span;
    });

    const parentMiddleware = getMiddleware();
    const mounted = mountReactive(TopicIcon, {
      topic: {id: 1, icon_emoji_id: '10', icon_color: 1, title: 'A'},
      middleware: parentMiddleware.get()
    });
    await flush();
    expect(mounted.host.textContent).toBe('topic-1');

    mounted.props.topic = {id: 2, icon_emoji_id: '20', icon_color: 1, title: 'B'};
    await flush();
    expect(mounted.host.textContent).toBe('topic-1');
    expect(cleaned).toEqual([]);

    secondGate.resolve();
    await flush();
    expect(mounted.host.textContent).toBe('topic-2');
    expect(cleaned).toEqual([1]);

    mounted.handle.unmount();
    expect(cleaned).toEqual([1, 2]);
    parentMiddleware.destroy();
  });

  it('FolderTitle uses child middleware cleaned after swap and skips no-op re-renders', async() => {
    const cleaned = [];
    let renderCount = 0;
    wrapFolderTitleMock.mockImplementation((title, middleware) => {
      const id = ++renderCount;
      middleware.onClean(() => cleaned.push(id));
      const frag = document.createDocumentFragment();
      const span = document.createElement('span');
      span.dataset.renderId = String(id);
      span.textContent = title.text;
      frag.append(span);
      return frag;
    });

    const parentMiddleware = getMiddleware();
    const mounted = mountReactive(FolderTitle, {
      title: {text: 'Work', entities: []},
      middleware: parentMiddleware.get(),
      textColor: 'primary-text-color'
    });
    await flush();
    expect(renderCount).toBe(1);
    expect(mounted.host.querySelector('[data-render-id="1"]')?.textContent).toBe('Work');

    // Equivalent new object should not re-render
    mounted.props.title = {text: 'Work', entities: []};
    await flush();
    expect(renderCount).toBe(1);
    expect(cleaned).toEqual([]);

    // Changed title should swap atomically and clean previous child middleware
    mounted.props.title = {text: 'Personal', entities: []};
    await flush();
    expect(renderCount).toBe(2);
    expect(mounted.host.querySelector('[data-render-id="2"]')?.textContent).toBe('Personal');
    expect(cleaned).toEqual([1]);

    mounted.handle.unmount();
    expect(cleaned).toEqual([1, 2]);
    parentMiddleware.destroy();
  });

  it('StarGiftSticker stages replacement off-DOM and watches stable doc.id', async() => {
    const secondRender = deferred();
    const cleaned = [];
    wrapStickerMock.mockImplementation(async({doc, div, middleware}) => {
      middleware.onClean(() => cleaned.push(doc.id));
      const render = (async() => {
        if(doc.id === 'doc-2') await secondRender.promise;
        const img = document.createElement('img');
        img.dataset.docId = String(doc.id);
        div.append(img);
      })();
      return {render};
    });

    const mounted = mountReactive(StarGiftSticker, {
      doc: {_: 'document', id: 'doc-1', attributes: []},
      size: 96
    });
    await flush();
    expect(mounted.host.querySelector('img[data-doc-id="doc-1"]')).not.toBeNull();
    expect(wrapStickerMock).toHaveBeenCalledTimes(1);

    // New object reference with same id must NOT re-render
    mounted.props.doc = {_: 'document', id: 'doc-1', attributes: []};
    await flush();
    expect(wrapStickerMock).toHaveBeenCalledTimes(1);

    // Different id keeps old sticker live until replacement resolves
    mounted.props.doc = {_: 'document', id: 'doc-2', attributes: []};
    await flush();
    expect(mounted.host.querySelector('img[data-doc-id="doc-1"]')).not.toBeNull();
    expect(cleaned).toEqual([]);

    secondRender.resolve();
    await flush();
    expect(mounted.host.querySelector('img[data-doc-id="doc-2"]')).not.toBeNull();
    expect(cleaned).toEqual(['doc-1']);

    mounted.handle.unmount();
    expect(cleaned).toEqual(['doc-1', 'doc-2']);
  });

  it('ProfileDetailViewer swaps gift sticker atomically and watches stable giftDocument.id', async() => {
    const secondRender = deferred();
    const cleaned = [];
    wrapStickerMock.mockImplementation(async({doc, div, middleware}) => {
      middleware.onClean(() => cleaned.push(doc.id));
      const render = (async() => {
        if(doc.id === 'gift-2') await secondRender.promise;
        const img = document.createElement('img');
        img.dataset.giftId = String(doc.id);
        div.append(img);
      })();
      return {render};
    });

    let listener;
    let currentSnapshot = {
      kind: 'gift',
      title: 'Gift',
      giftDocument: {_: 'document', id: 'gift-1', attributes: []},
      giftDetails: {title: 'Rose'}
    };
    const controller = {
      getSnapshot: () => currentSnapshot,
      subscribe: (cb) => {
        listener = cb;
        return () => {};
      },
      refresh: vi.fn(async() => {}),
      dispose: vi.fn(),
      close: vi.fn(),
      handleKeydown: vi.fn(),
      move: vi.fn()
    };

    const mounted = mountReactive(ProfileDetailViewer, {controller});
    await flush();
    expect(mounted.host.querySelector('img[data-gift-id="gift-1"]')).not.toBeNull();
    expect(wrapStickerMock).toHaveBeenCalledTimes(1);

    // Same giftDocument.id with a new object reference should not re-mount
    currentSnapshot = {
      ...currentSnapshot,
      giftDocument: {_: 'document', id: 'gift-1', attributes: []}
    };
    listener(currentSnapshot);
    await flush();
    expect(wrapStickerMock).toHaveBeenCalledTimes(1);

    // New giftDocument.id stages off-DOM and swaps atomically
    currentSnapshot = {
      ...currentSnapshot,
      giftDocument: {_: 'document', id: 'gift-2', attributes: []}
    };
    listener(currentSnapshot);
    await flush();
    expect(mounted.host.querySelector('img[data-gift-id="gift-1"]')).not.toBeNull();
    expect(cleaned).toEqual([]);

    secondRender.resolve();
    await flush();
    expect(mounted.host.querySelector('img[data-gift-id="gift-2"]')).not.toBeNull();
    expect(cleaned).toEqual(['gift-1']);

    mounted.handle.unmount();
    expect(cleaned).toEqual(['gift-1', 'gift-2']);
  });

  it('PrivacyProfilePhotoTab keeps old avatar mounted until wrapPhotoToAvatar resolves', async() => {
    const secondAvatarGate = deferred();
    const cleaned = [];
    avatarNewMock.mockImplementation(({middleware}) => {
      const node = document.createElement('div');
      node.className = 'mock-avatar';
      return {node, middleware};
    });
    wrapPhotoToAvatarMock.mockImplementation(async(avatar, photo) => {
      avatar.middleware.onClean(() => cleaned.push(photo.id));
      avatar.node.dataset.photoId = String(photo.id);
      if(photo.id === 'p2') await secondAvatarGate.promise;
    });

    let listener;
    let currentSnapshot = {
      isLoading: false,
      isRemoving: false,
      isUploading: false,
      fallback: {_: 'photo', id: 'p1'},
      uploadProgress: undefined,
      error: undefined
    };
    const controllerFactory = () => ({
      getSnapshot: () => currentSnapshot,
      subscribe: (cb) => {
        listener = cb;
        return () => {};
      },
      refresh: vi.fn(async() => {}),
      dispose: vi.fn()
    });

    const errors = [];
    const mounted = mountReactive(PrivacyProfilePhotoTab, {
      tab: {container: document.createElement('div')},
      myUserId: 1,
      controllerFactory,
      onError: (err) => errors.push(err),
      managers: {appProfileManager: {}}
    });
    await vi.waitFor(() => {
      expect(errors).toEqual([]);
      expect(mounted.host.querySelector('.mock-avatar[data-photo-id="p1"]')).not.toBeNull();
    });
    expect(cleaned).toEqual([]);

    currentSnapshot = {...currentSnapshot, fallback: {_: 'photo', id: 'p2'}};
    listener(currentSnapshot);
    await flush();
    // Old avatar must remain visible while p2 is resolving
    expect(mounted.host.querySelector('.mock-avatar[data-photo-id="p1"]')).not.toBeNull();
    expect(cleaned).toEqual([]);

    secondAvatarGate.resolve();
    await vi.waitFor(() => {
      expect(mounted.host.querySelector('.mock-avatar[data-photo-id="p2"]')).not.toBeNull();
    });
    expect(cleaned).toEqual(['p1']);

    mounted.handle.unmount();
    expect(cleaned).toEqual(['p1', 'p2']);
  });

  it('AlbumThumbs stages replacement thumb off-DOM before destroying previous middleware', async() => {
    const secondLoad = deferred();
    const cleaned = [];
    wrapPhotoMock.mockImplementation(async({photo, container, middleware}) => {
      middleware.onClean(() => cleaned.push(photo.id));
      const full = (async() => {
        if(photo.id === 'img-2') await secondLoad.promise;
        const img = document.createElement('img');
        img.dataset.photoId = String(photo.id);
        container.append(img);
      })();
      return {loadPromises: {thumb: Promise.resolve(), full}};
    });

    const photo1 = {_: 'photo', id: 'img-1', sizes: [{_: 'photoSize', type: 'm', w: 100, h: 100}]};
    const photo2 = {_: 'photo', id: 'img-2', sizes: [{_: 'photoSize', type: 'm', w: 100, h: 100}]};
    const photo3 = {_: 'photo', id: 'img-3', sizes: [{_: 'photoSize', type: 'm', w: 100, h: 100}]};
    const state = reactive({
      current: 0,
      items: [
        {media: photo1, message: {id: 1}},
        {media: photo3, message: {id: 3}}
      ]
    });

    const mounted = mountReactive(AlbumThumbs, {
      state,
      onSelect: vi.fn(),
      desktopSizes: {box: 56, height: 48, width: 48, maxWidth: 96, gap: 4, gapCurrent: 8},
      mobileSizes: {box: 56, height: 48, width: 48, maxWidth: 96, gap: 4, gapCurrent: 8},
      computeLayout: (widths) => ({
        widths,
        lefts: widths.map((_, i) => i * 52)
      })
    });
    await flush();
    expect(mounted.host.querySelector('img[data-photo-id="img-1"]')).not.toBeNull();
    expect(cleaned).toEqual([]);

    // Replace item 0 with photo2 while its load is pending
    state.items = [
      {media: photo2, message: {id: 2}},
      {media: photo3, message: {id: 3}}
    ];
    await flush();
    expect(mounted.host.querySelector('img[data-photo-id="img-1"]')).not.toBeNull();
    expect(cleaned).toEqual([]);

    secondLoad.resolve();
    await flush();
    expect(mounted.host.querySelector('img[data-photo-id="img-2"]')).not.toBeNull();
    expect(cleaned).toEqual(['img-1']);

    mounted.handle.unmount();
    expect(cleaned).toContain('img-2');
    expect(cleaned).toContain('img-3');
  });
});
