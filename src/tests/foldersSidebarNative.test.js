import {nextTick, ref, shallowRef} from 'vue';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {mountVue} from '@/vue';

const sortableState = vi.hoisted(() => ({instances: []}));
const middlewareState = vi.hoisted(() => ({instances: []}));
let folderItems;
let isPremium;
let selectedFolderId;
let shown;

vi.mock('@components/icon', () => ({getIconContent: (icon) => `glyph:${icon}`}));
vi.mock('@lib/langPack', () => ({
  default: {format: (key) => key}
}));
vi.mock('@/vue/composables/useFoldersSidebar', () => ({
  default: () => ({foldersSidebarShown: shown})
}));
vi.mock('@/vue/composables/useFolders', () => ({
  default: () => ({folderItems, isPremium, selectedFolderId})
}));
vi.mock('@helpers/middleware', () => ({
  getMiddleware: () => {
    const middleware = {destroy: vi.fn(), get: vi.fn(() => ({}))};
    middlewareState.instances.push(middleware);
    return middleware;
  }
}));
vi.mock('@helpers/dom/sortable', () => ({
  default: class SortableMock {
    constructor(options) {
      this.options = options;
      sortableState.instances.push(this);
    }
  }
}));
vi.mock('@components/sidebarLeft/foldersSidebarContent/FolderItem.vue', async() => {
  const {h} = await import('vue');
  return {
    default: {
      emits: ['click', 'reorder-keydown'],
      props: ['canReorder', 'icon', 'item', 'label', 'reorderActive', 'selectedFolderId', 'title'],
      setup(props, {emit}) {
        return () => h('div', {
          'data-filter-id': props.item?.id,
          'data-testid': props.item ? `folder-item-${props.item.id}` : 'folder-menu'
        }, [
          h('button', {
            class: 'folders-sidebar__folder-activation',
            onClick: () => emit('click')
          }, props.item?.name || props.label),
          props.item && props.canReorder ? h('button', {
            'aria-pressed': String(props.reorderActive),
            class: 'folder-reorder-handle',
            onKeydown: (event) => emit('reorder-keydown', event)
          }) : undefined
        ]);
      }
    }
  };
});

import FoldersSidebar from '@components/sidebarLeft/foldersSidebarContent/FoldersSidebar.vue';

const makeItems = () => [
  {chatsCount: 1, id: 0, name: 'All Chats', notifications: {count: 0, muted: false}},
  {chatsCount: 1, id: 2, name: 'Work', notifications: {count: 2, muted: false}},
  {chatsCount: 1, id: 3, name: 'Personal', notifications: {count: 3, muted: false}}
];

function mountSidebar(props = {}) {
  const host = document.createElement('div');
  const mount = mountVue({component: FoldersSidebar, target: host, props});
  return {app: mount, host};
}

async function settle() {
  await nextTick();
  await nextTick();
}

function renderedOrder(host) {
  return [...host.querySelectorAll('[data-filter-id]')].map((element) => Number(element.dataset.filterId));
}

describe('native Vue folders sidebar', () => {
  beforeEach(() => {
    folderItems = shallowRef(makeItems());
    isPremium = ref(false);
    selectedFolderId = ref(0);
    shown = ref(true);
    middlewareState.instances.length = 0;
    sortableState.instances.length = 0;
  });
  afterEach(() => document.body.replaceChildren());

  it('reflects live item/selection updates without replacing canonical ownership', async() => {
    const mounted = mountSidebar();
    await settle();
    expect(renderedOrder(mounted.host)).toEqual([0, 2, 3]);

    folderItems.value = [makeItems()[0], makeItems()[2], {chatsCount: 1, id: 4, name: 'News'}];
    selectedFolderId.value = 3;
    await settle();
    expect(renderedOrder(mounted.host)).toEqual([0, 3, 4]);
    mounted.app.unmount();
  });

  it('creates Sortable only while visible and destroys every mounted middleware', async() => {
    const onMounted = vi.fn();
    const onUnmounted = vi.fn();
    const mounted = mountSidebar({onMounted, onUnmounted});
    await settle();

    expect(sortableState.instances).toHaveLength(1);
    expect(sortableState.instances[0].options.handleSelector).toBe('.folder-reorder-handle');
    expect(sortableState.instances[0].options.keyAttribute).toBe('filterId');
    expect(onMounted).toHaveBeenCalledOnce();

    shown.value = false;
    await settle();
    expect(middlewareState.instances[0].destroy).toHaveBeenCalledOnce();
    expect(onUnmounted).toHaveBeenCalledOnce();

    shown.value = true;
    await settle();
    expect(sortableState.instances).toHaveLength(2);
    mounted.app.unmount();
    expect(middlewareState.instances[1].destroy).toHaveBeenCalledOnce();
    expect(onUnmounted).toHaveBeenCalledTimes(2);
  });

  it('previews and commits keyboard reorder while keeping All Chats locked', async() => {
    const onFolderOrderCommit = vi.fn();
    const onFolderOrderPreview = vi.fn();
    const mounted = mountSidebar({onFolderOrderCommit, onFolderOrderPreview});
    await settle();

    expect(mounted.host.querySelector('[data-testid="folder-item-0"] .folder-reorder-handle')).toBeNull();
    const handle = mounted.host.querySelector('[data-testid="folder-item-3"] .folder-reorder-handle');
    handle.dispatchEvent(new KeyboardEvent('keydown', {bubbles: true, key: ' '}));
    handle.dispatchEvent(new KeyboardEvent('keydown', {bubbles: true, key: 'ArrowUp'}));
    await settle();

    expect(renderedOrder(mounted.host)).toEqual([0, 3, 2]);
    expect(onFolderOrderPreview).toHaveBeenLastCalledWith([0, 3, 2]);
    const activeHandle = mounted.host.querySelector('[data-testid="folder-item-3"] .folder-reorder-handle');
    expect(activeHandle.getAttribute('aria-pressed')).toBe('true');
    activeHandle.dispatchEvent(new KeyboardEvent('keydown', {bubbles: true, key: 'Enter'}));
    expect(onFolderOrderCommit).toHaveBeenCalledWith([0, 3, 2]);
    mounted.app.unmount();
  });
});
