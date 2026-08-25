import {createApp, defineComponent, h, nextTick, reactive} from 'vue';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const manager = vi.hoisted(() => ({
  getCustomEmojiDocument: vi.fn()
}));

vi.mock('@/vue/adapters', () => ({
  createManagerAccess: () => ({get: () => manager})
}));
vi.mock('@components/icon', () => ({
  getIconContent: (icon) => `glyph:${icon}`
}));
vi.mock('@components/vueTabs/StickerMedia.vue', async() => {
  const {h} = await import('vue');
  return {
    default: {
      emits: ['error'],
      props: ['autoplay', 'document', 'group', 'loop', 'manager', 'size', 'textColor'],
      setup(props, {emit}) {
        return () => h('button', {
          'data-autoplay': String(props.autoplay),
          'data-document-id': String(props.document.id),
          'data-group': props.group,
          'data-loop': String(props.loop),
          'data-size': String(props.size),
          'data-text-color': props.textColor,
          'data-testid': 'sticker-media',
          onClick: () => emit('error', new Error('media failed'))
        });
      }
    }
  };
});

import FolderAnimatedIcon from '@components/sidebarLeft/foldersSidebarContent/FolderAnimatedIcon.vue';
import FolderItem from '@components/sidebarLeft/foldersSidebarContent/FolderItem.vue';

function deferred() {
  let reject;
  let resolve;
  const promise = new Promise((nextResolve, nextReject) => {
    reject = nextReject;
    resolve = nextResolve;
  });
  return {promise, reject, resolve};
}

function mountReactive(component, initialProps) {
  const props = reactive(initialProps);
  const host = document.createElement('div');
  const root = defineComponent({
    setup: () => () => h(component, props)
  });
  const app = createApp(root);
  app.mount(host);
  return {app, host, props};
}

async function settle() {
  await Promise.resolve();
  await nextTick();
}

describe('native Vue folder animated icon', () => {
  beforeEach(() => manager.getCustomEmojiDocument.mockReset());
  afterEach(() => document.body.replaceChildren());

  it('renders native emoji without loading a document', async() => {
    const mounted = mountReactive(FolderAnimatedIcon, {
      color: 'primary-color',
      emoji: '🧭',
      size: 30
    });
    await settle();

    const emoji = mounted.host.querySelector('.folders-sidebar__folder-item-native-emoji');
    expect(emoji?.textContent).toBe('🧭');
    expect(emoji?.parentElement?.getAttribute('style')).toContain('color: var(--primary-color)');
    expect(manager.getCustomEmojiDocument).not.toHaveBeenCalled();
    mounted.app.unmount();
  });

  it('loads documents and passes deterministic playback props to StickerMedia', async() => {
    manager.getCustomEmojiDocument.mockResolvedValue({id: 'document-7'});
    const mounted = mountReactive(FolderAnimatedIcon, {
      color: 'folders-sidebar-item-color',
      docId: 7,
      dontAnimate: true,
      size: 30
    });
    await settle();

    expect(manager.getCustomEmojiDocument).toHaveBeenCalledWith(7);
    const media = mounted.host.querySelector('[data-testid="sticker-media"]');
    expect(media?.getAttribute('data-document-id')).toBe('document-7');
    expect(media?.getAttribute('data-autoplay')).toBe('false');
    expect(media?.getAttribute('data-loop')).toBe('false');
    expect(media?.getAttribute('data-size')).toBe('30');
    expect(media?.getAttribute('data-group')).toBe('FOLDERS-SIDEBAR');
    expect(media?.getAttribute('data-text-color')).toBe('folders-sidebar-item-color');
    mounted.props.color = 'folders-sidebar-item-selected-color';
    await nextTick();
    expect(media?.getAttribute('data-text-color')).toBe('folders-sidebar-item-selected-color');
    mounted.app.unmount();
  });

  it('ignores stale loads and stale failures after updates', async() => {
    const first = deferred();
    const second = deferred();
    manager.getCustomEmojiDocument
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const onFail = vi.fn();
    const mounted = mountReactive(FolderAnimatedIcon, {
      color: 'primary-color',
      docId: 1,
      onFail,
      size: 30
    });

    mounted.props.docId = 2;
    await nextTick();
    first.reject(new Error('stale failure'));
    second.resolve({id: 'current'});
    await settle();

    expect(onFail).not.toHaveBeenCalled();
    expect(mounted.host.querySelector('[data-testid="sticker-media"]')?.getAttribute('data-document-id')).toBe('current');
    mounted.app.unmount();
  });

  it('reports current load/media failures and suppresses work after unmount', async() => {
    manager.getCustomEmojiDocument.mockResolvedValueOnce(undefined);
    const onFail = vi.fn();
    const missing = mountReactive(FolderAnimatedIcon, {color: 'primary-color', docId: 1, onFail, size: 30});
    await settle();
    expect(onFail).toHaveBeenCalledOnce();
    missing.app.unmount();

    manager.getCustomEmojiDocument.mockResolvedValueOnce({id: 'broken'});
    const media = mountReactive(FolderAnimatedIcon, {color: 'primary-color', docId: 2, onFail, size: 30});
    await settle();
    media.host.querySelector('[data-testid="sticker-media"]').click();
    expect(onFail).toHaveBeenCalledTimes(2);
    media.app.unmount();

    const pending = deferred();
    manager.getCustomEmojiDocument.mockReturnValueOnce(pending.promise);
    const unmounted = mountReactive(FolderAnimatedIcon, {color: 'primary-color', docId: 3, onFail, size: 30});
    unmounted.app.unmount();
    pending.resolve(undefined);
    await settle();
    expect(onFail).toHaveBeenCalledTimes(2);
  });
});

describe('native Vue folder item', () => {
  beforeEach(() => manager.getCustomEmojiDocument.mockReset());

  it('renders selected, unread, badge, label, and active reorder state', async() => {
    const mounted = mountReactive(FolderItem, {
      canReorder: true,
      item: {
        id: 4,
        icon: 'folder',
        name: 'Work',
        notifications: {count: 12, muted: true}
      },
      reorderActive: true,
      selectedFolderId: 4
    });
    await nextTick();

    const item = mounted.host.querySelector('[data-testid="folder-item-4"]');
    const activation = item.querySelector('.folders-sidebar__folder-activation');
    const handle = item.querySelector('.folder-reorder-handle');
    expect(item.classList.contains('folders-sidebar__folder-item--selected')).toBe(true);
    expect(activation.getAttribute('aria-label')).toBe('Work');
    expect(activation.getAttribute('aria-current')).toBe('page');
    expect(item.querySelector('.folders-sidebar__folder-item-icon')?.textContent).toBe('glyph:folder');
    expect(item.querySelector('.folders-sidebar__folder-item-badge')?.classList.contains('badge-gray')).toBe(true);
    expect(item.querySelector('.identity-glyph')?.textContent).toBe('12');
    expect(handle.getAttribute('aria-label')).toBe('Move Work');
    expect(handle.getAttribute('aria-pressed')).toBe('true');
    mounted.app.unmount();
  });

  it('updates unread state and falls back to the glyph when a custom icon fails', async() => {
    manager.getCustomEmojiDocument.mockResolvedValue({id: 'custom'});
    const mounted = mountReactive(FolderItem, {
      item: {
        id: 2,
        icon: 'folder',
        iconDocId: 7,
        name: 'Projects',
        notifications: {count: 3, muted: false}
      },
      selectedFolderId: 0
    });
    await settle();

    expect(mounted.host.querySelector('[data-testid="sticker-media"]')).not.toBeNull();
    mounted.host.querySelector('[data-testid="sticker-media"]').click();
    await nextTick();
    expect(mounted.host.querySelector('.folders-sidebar__folder-item-icon')?.textContent).toBe('glyph:folder');
    expect(mounted.host.querySelector('.folders-sidebar__folder-item-badge')?.classList.contains('badge-primary')).toBe(true);

    mounted.props.item.notifications.count = 0;
    await nextTick();
    expect(mounted.host.querySelector('.folders-sidebar__folder-item-badge')).toBeNull();
    mounted.app.unmount();
  });
});
