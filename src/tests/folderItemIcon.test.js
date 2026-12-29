import {h, nextTick, reactive} from 'vue';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {mountVue} from '@/vue';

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
import {segmentFolderTitle} from '@components/sidebarLeft/foldersSidebarContent/folderTitleSegments';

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
  const mount = mountVue({component, target: host, props});
  return {app: mount, host, props};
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

  it('keeps the previous StickerMedia mounted while a replacement docId loads', async() => {
    const replacement = deferred();
    manager.getCustomEmojiDocument
      .mockResolvedValueOnce({id: 'document-1'})
      .mockReturnValueOnce(replacement.promise);
    const mounted = mountReactive(FolderAnimatedIcon, {
      color: 'primary-color',
      docId: 1,
      size: 30
    });
    await settle();

    const initialMedia = mounted.host.querySelector('[data-testid="sticker-media"]');
    expect(initialMedia?.getAttribute('data-document-id')).toBe('document-1');

    mounted.props.docId = 2;
    await settle();
    // Previous media must remain live until replacement resolves
    const pendingMedia = mounted.host.querySelector('[data-testid="sticker-media"]');
    expect(pendingMedia).toBe(initialMedia);
    expect(pendingMedia?.getAttribute('data-document-id')).toBe('document-1');

    replacement.resolve({id: 'document-2'});
    await settle();
    expect(mounted.host.querySelector('[data-testid="sticker-media"]')?.getAttribute('data-document-id')).toBe('document-2');
    mounted.app.unmount();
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
    expect(item.querySelector('.folder-reorder-handle')).toBeNull();
    expect(item.classList.contains('folders-sidebar__folder-item--selected')).toBe(true);
    expect(activation.getAttribute('aria-label')).toBe('Work');
    expect(activation.getAttribute('aria-current')).toBe('page');
    expect(activation.getAttribute('aria-pressed')).toBe('true');
    expect(item.querySelector('.folders-sidebar__folder-item-icon')?.textContent).toBe('glyph:folder');
    expect(item.querySelector('.folders-sidebar__folder-item-badge')?.classList.contains('badge-gray')).toBe(true);
    expect(item.querySelector('.identity-glyph')?.textContent).toBe('12');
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

  it('segments and renders multiple non-edge custom emoji in UTF-16 order', async() => {
    const title = {
      text: 'A😀B🙂C',
      entities: [
        {_: 'messageEntityCustomEmoji', document_id: 22, offset: 4, length: 2},
        {_: 'messageEntityCustomEmoji', document_id: 11, offset: 1, length: 2}
      ]
    };
    expect(segmentFolderTitle(title)).toEqual([
      {type: 'text', key: 'text:0:1', text: 'A'},
      {type: 'customEmoji', documentId: 11, key: '1:2:11:1', text: '😀'},
      {type: 'text', key: 'text:3:4', text: 'B'},
      {type: 'customEmoji', documentId: 22, key: '4:2:22:0', text: '🙂'},
      {type: 'text', key: 'text:6:7', text: 'C'}
    ]);
    manager.getCustomEmojiDocument.mockImplementation(async(id) => ({id: `document-${id}`}));
    const mounted = mountReactive(FolderItem, {
      item: {id: 8, dontAnimate: true, title},
      selectedFolderId: 8
    });
    await settle();

    const name = mounted.host.querySelector('.folders-sidebar__folder-item-name');
    const children = [...name.children];
    expect(children.map((child) => child.querySelector('[data-testid="sticker-media"]')?.getAttribute('data-document-id') ||
      child.textContent
    )).toEqual(['A', 'document-11', 'B', 'document-22', 'C']);
    expect(name.querySelectorAll('[data-text-color="primary-color"]')).toHaveLength(2);
    expect(name.querySelectorAll('[data-autoplay="false"][data-loop="false"]')).toHaveLength(2);
    expect(name.getAttribute('aria-hidden')).toBe('true');
    expect(mounted.host.querySelector('.folders-sidebar__folder-activation').getAttribute('aria-label')).toBe(title.text);
    mounted.props.selectedFolderId = 0;
    await nextTick();
    expect(name.querySelectorAll('[data-text-color="folders-sidebar-item-color"]')).toHaveLength(2);

    children[1].querySelector('[data-testid="sticker-media"]').click();
    await nextTick();
    expect(name.textContent).toBe('A😀BC');
    name.querySelector('[data-document-id="document-22"]').click();
    await nextTick();
    expect(name.textContent).toBe(title.text);
    mounted.app.unmount();
  });

  it('renders plain titles without custom emoji media', async() => {
    const mounted = mountReactive(FolderItem, {
      item: {id: 9, title: {text: 'Plain folder', entities: []}},
      selectedFolderId: 0
    });
    await nextTick();

    expect(mounted.host.querySelector('.folders-sidebar__folder-item-name')?.textContent).toBe('Plain folder');
    expect(mounted.host.querySelector('[data-testid="sticker-media"]')).toBeNull();
    expect(manager.getCustomEmojiDocument).not.toHaveBeenCalled();
    mounted.app.unmount();
  });
});
