import {createMyStoriesController} from '@components/vueTabs/myStoriesModel';
import {mockBackend} from '@/tests/helpers/mockBackend';
import {BACKEND_EVENTS} from '@backend';

function story(id, pinned = true, pinnedIndex) {
  return {_: 'storyItem', id, date: id, pFlags: {pinned}, pinnedIndex, media: {photo: {}}};
}

function createEvents() {
  const listeners = new Map();
  return {
    addEventListener(name, listener) {
      const values = listeners.get(name) || new Set();
      values.add(listener);
      listeners.set(name, values);
    },
    removeEventListener(name, listener) {
      listeners.get(name)?.delete(listener);
    },
    emit(name, payload) {
      listeners.get(name)?.forEach((listener) => listener(payload));
    },
    count() {
      return [...listeners.values()].reduce((total, values) => total + values.size, 0);
    }
  };
}

function createStoriesService(overrides = {}) {
  return {
    getPinnedStories: vi.fn(async() => ({count: 2, stories: [story(2), story(1)]})),
    getStoriesArchive: vi.fn(async() => ({count: 1, stories: [story(3, false)]})),
    togglePinnedStory: vi.fn(async() => {}),
    toggleStoryPinnedToTop: vi.fn(async() => {}),
    deleteStories: vi.fn(async() => {}),
    getAlbums: vi.fn(async() => []),
    reorderAlbums: vi.fn(async() => {}),
    getAlbumStories: vi.fn(async() => ({count: 0, stories: []})),
    ...overrides
  };
}

function setup({payload = {}, stories = createStoriesService(), events = createEvents(), ...options} = {}) {
  mockBackend({
    stories,
    peers: {peekPeer: () => ({_: 'user', id: 99}), getPeer: vi.fn(async() => ({_: 'user', id: 99}))},
    session: {peekMyId: () => 99}
  });
  const controller = createMyStoriesController({
    payload,
    peerId: 99,
    events,
    openStory: vi.fn(),
    ...options
  });
  return {controller, stories, events};
}

describe('myStoriesModel', () => {
  it('distinguishes unknown loading, known success, and known empty collections', async() => {
    const loading = setup();
    expect(loading.controller.getSnapshot()).toMatchObject({status: 'loading', countKnown: false, isEmpty: false});
    await loading.controller.start();
    expect(loading.controller.getSnapshot()).toMatchObject({status: 'success', count: 2, isReady: true});

    const empty = setup({stories: createStoriesService({getPinnedStories: vi.fn(async() => ({count: 0, stories: []}))})});
    await empty.controller.start();
    expect(empty.controller.getSnapshot()).toMatchObject({status: 'empty', countKnown: true, isEmpty: true});
  });

  it('shows a retryable error and ignores an older failed request', async() => {
    const stories = createStoriesService();
    stories.getPinnedStories.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({count: 1, stories: [story(5)]});
    const {controller} = setup({stories});
    await controller.start();
    expect(controller.getSnapshot().status).toBe('error');
    await controller.retry();
    expect(controller.getSnapshot()).toMatchObject({status: 'success', count: 1});
  });

  it('reconciles live adds, updates, profile/archive transitions, pin order, and deletion', async () => {
    const {controller, events} = setup();
    await controller.start();
    events.emit(BACKEND_EVENTS.STORY_NEW, {peerId: 99, story: story(4)});
    expect(controller.getSnapshot().items.map(({id}) => id)).toEqual([4, 2, 1]);
    events.emit(BACKEND_EVENTS.STORY_UPDATE, {peerId: 99, story: story(1, true, 0), modifiedPinnedToTop: true});
    expect(controller.getSnapshot().items.map(({id}) => id)).toEqual([1, 4, 2]);
    events.emit(BACKEND_EVENTS.STORY_UPDATE, {peerId: 99, story: story(2, false), modifiedPinned: true});
    expect(controller.getSnapshot().items.map(({id}) => id)).toEqual([1, 4]);
    events.emit(BACKEND_EVENTS.STORY_DELETED, {peerId: 99, id: 4});
    expect(controller.getSnapshot().items.map(({id}) => id)).toEqual([1]);

    const archive = setup({payload: {isArchive: true}, events});
    await archive.controller.start();
    events.emit(BACKEND_EVENTS.STORY_UPDATE, {peerId: 99, story: story(3, true), modifiedPinned: true});
    expect(archive.controller.getSnapshot().items).toEqual([]);
  });

  it('loads subsequent pages from the last visible story without duplicates', async() => {
    const stories = createStoriesService();
    stories.getPinnedStories
      .mockResolvedValueOnce({count: 3, stories: [story(3), story(2)]})
      .mockResolvedValueOnce({count: 3, stories: [story(2), story(1)]});
    const {controller} = setup({stories});
    await controller.start();
    expect(controller.getSnapshot().hasMore).toBe(true);
    await controller.loadMore();
    expect(stories.getPinnedStories).toHaveBeenLastCalledWith(99, 30, 2);
    expect(controller.getSnapshot().items.map(({id}) => id)).toEqual([3, 2, 1]);
  });

  it('capability-gates and clears selection after move, pin, and confirmed delete mutations', async() => {
    const {controller, stories} = setup();
    await controller.start();
    controller.toggleSelection(2);
    await vi.waitFor(() => expect(controller.getSnapshot()).toMatchObject({selectedCount: 1, canPin: true, canDelete: true}));
    await controller.pinSelected();
    expect(stories.toggleStoryPinnedToTop).toHaveBeenCalledWith(99, [2], true);
    expect(controller.getSnapshot().selectedCount).toBe(0);

    controller.toggleSelection(1);
    await controller.moveSelected();
    expect(stories.togglePinnedStory).toHaveBeenCalledWith(99, [1], false);

    controller.toggleSelection(2);
    const confirmDelete = vi.fn(async() => true);
    await controller.deleteSelected(confirmDelete);
    expect(confirmDelete).toHaveBeenCalledWith(1);
    expect(stories.deleteStories).toHaveBeenCalledWith(99, [2]);
    expect(controller.getSnapshot()).toMatchObject({selecting: false, selectedCount: 0});
  });

  it('opens the viewer at the exact clicked story with its neighbors', async () => {
    const openStory = vi.fn();
    const {controller} = setup({openStory});
    await controller.start();
    const target = document.createElement('button');
    controller.openStory(1, target);
    expect(openStory).toHaveBeenCalledWith(expect.objectContaining({
      peerId: 99,
      id: 1,
      index: 1,
      count: 2,
      target
    }));
    expect(openStory.mock.calls[0][0].stories.map(({id}) => id)).toEqual([2, 1]);
  });

  it('loads albums after render and opens an album in the story viewer', async() => {
    const openStory = vi.fn();
    const stories = createStoriesService({
      getAlbums: vi.fn(async() => [{album_id: 4, title: 'Trips'}]),
      getAlbumStories: vi.fn(async() => ({count: 1, stories: [story(9)]}))
    });
    const {controller} = setup({stories, openStory});
    await controller.start();
    await vi.waitFor(() => expect(controller.getSnapshot().albums).toEqual([{album_id: 4, title: 'Trips'}]));
    const target = document.createElement('button');
    await expect(controller.openAlbum(4, target)).resolves.toBe(true);
    expect(stories.getAlbumStories).toHaveBeenCalledWith(99, 4, 30, 0);
    expect(openStory).toHaveBeenCalledWith(expect.objectContaining({peerId: 99, index: 0, target}));
  });

  it('reorders albums optimistically and restores the server order on failure', async() => {
    const reorderAlbums = vi.fn(async() => {});
    const stories = createStoriesService({
      getAlbums: vi.fn(async() => [
        {album_id: 1, title: 'One'},
        {album_id: 2, title: 'Two'}
      ]),
      reorderAlbums
    });
    const {controller} = setup({stories});
    await controller.start();
    await vi.waitFor(() => expect(controller.getSnapshot().albums).toHaveLength(2));
    await expect(controller.moveAlbumBefore(2, 1)).resolves.toBe(true);
    expect(reorderAlbums).toHaveBeenCalledWith(99, [2, 1]);
    expect(controller.getSnapshot().albums.map(({album_id}) => album_id)).toEqual([2, 1]);

    reorderAlbums.mockRejectedValueOnce(new Error('offline'));
    await expect(controller.moveAlbumBefore(1, 2)).resolves.toBe(false);
    expect(controller.getSnapshot().albums.map(({album_id}) => album_id)).toEqual([2, 1]);
    controller.dispose();
  });

  it('removes all event listeners and suppresses async preview updates on disposal', async () => {
    let resolvePreview;
    const preview = new Promise((resolve) => resolvePreview = resolve);
    const {controller, events} = setup({resolvePreview: () => preview});
    const listener = vi.fn();
    controller.subscribe(listener);
    await controller.start();
    expect(events.count()).toBe(4);
    const callsBeforeDispose = listener.mock.calls.length;
    controller.dispose();
    resolvePreview('blob:preview');
    await Promise.resolve();
    events.emit(BACKEND_EVENTS.STORY_DELETED, {peerId: 99, id: 2});
    expect(events.count()).toBe(0);
    expect(listener).toHaveBeenCalledTimes(callsBeforeDispose);
  });
});
