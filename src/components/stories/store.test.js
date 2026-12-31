import {beforeEach, describe, expect, it, vi} from 'vitest';

const hoisted = vi.hoisted(() => {
  const listeners = new Map();
  const rootScope = {
    addEventListener: vi.fn((name, fn) => {
      if(!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name).add(fn);
    }),
    removeEventListener: vi.fn((name, fn) => {
      listeners.get(name)?.delete(fn);
    }),
    emit: (name, payload) => {
      for(const fn of [...(listeners.get(name) || [])]) fn(payload);
    },
    clear: () => listeners.clear()
  };
  const storiesApi = {
    getAllStories: vi.fn(),
    getPeerStories: vi.fn(),
    getPinnedStories: vi.fn(),
    getStoriesArchive: vi.fn(),
    getAlbumStories: vi.fn()
  };
  return {rootScope, storiesApi};
});

vi.mock('@lib/rootScope', () => ({default: hoisted.rootScope}));
vi.mock('@backend', () => ({
  default: {
    stories: hoisted.storiesApi,
    model: {
      story: {
        hasMore: (res) => !!res?.pFlags?.has_more
      }
    }
  }
}));

import {createStoriesStore} from '@components/stories/store';

function makeStory(id, caption = '') {
  return {_: 'storyItem', id, caption, pFlags: {}};
}

describe('stories/store characterization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hoisted.rootScope.clear();
  });

  it('appends a new story while viewer is open, updates edited story in place, and removes deleted story', async() => {
    const peerStories = {
      peerId: 10,
      maxReadId: 1,
      stories: [makeStory(1, 'first'), makeStory(2, 'second')]
    };
    hoisted.storiesApi.getAllStories.mockResolvedValue({
      state: 's1',
      pFlags: {},
      peer_stories: [peerStories]
    });

    const store = createStoriesStore({});
    await store.actions.load();
    expect(store.state.peers).toHaveLength(1);
    expect(store.state.peers[0].stories.map((s) => s.id)).toEqual([1, 2]);

    // 1. New story arrives via story_new
    hoisted.rootScope.emit('story_new', {peerId: 10, story: makeStory(3, 'third')});
    expect(store.state.peers[0].stories.map((s) => s.id)).toEqual([1, 2, 3]);

    // 2. Story edited arrives via story_update
    hoisted.rootScope.emit('story_update', {peerId: 10, story: makeStory(2, 'second-edited')});
    expect(store.state.peers[0].stories.map((s) => s.caption)).toEqual(['first', 'second-edited', 'third']);

    // 3. Story deleted arrives via story_deleted
    hoisted.rootScope.emit('story_deleted', {peerId: 10, id: 2});
    expect(store.state.peers[0].stories.map((s) => s.id)).toEqual([1, 3]);

    store.dispose();
  });

  it('computes initial index from maxReadId (read state) and resets indexes', async() => {
    hoisted.storiesApi.getAllStories.mockResolvedValue({
      state: 's1',
      pFlags: {},
      peer_stories: [{
        peerId: 20,
        maxReadId: 5,
        stories: [makeStory(3), makeStory(5), makeStory(7), makeStory(9)]
      }]
    });

    const store = createStoriesStore({});
    await store.actions.load();

    // First unread story (id > 5) is at index 2 (id=7)
    expect(store.state.peers[0].index).toBe(2);

    store.actions.set({peer: store.state.peers[0], index: 0});
    expect(store.state.peers[0].index).toBe(0);

    store.actions.resetIndexes();
    expect(store.state.peers[0].index).toBe(2);

    store.dispose();
  });

  it('sorts peers by peerId and navigates next/previous across peers in order', async() => {
    hoisted.storiesApi.getAllStories.mockResolvedValue({
      state: 's1',
      pFlags: {},
      peer_stories: [
        {peerId: 30, maxReadId: 0, stories: [makeStory(301)]},
        {peerId: 10, maxReadId: 0, stories: [makeStory(101), makeStory(102)]}
      ]
    });

    const store = createStoriesStore({});
    await store.actions.load();

    expect(store.state.peers.map((p) => p.peerId)).toEqual([10, 30]);
    expect(store.state.index).toBe(0);
    expect(store.state.peer.index).toBe(0);

    store.actions.next();
    expect(store.state.index).toBe(0);
    expect(store.state.peer.index).toBe(1);

    store.actions.next();
    expect(store.state.index).toBe(1);
    expect(store.state.peer.peerId).toBe(30);
    expect(store.state.peer.index).toBe(0);

    store.actions.previous();
    expect(store.state.index).toBe(0);
    expect(store.state.peer.peerId).toBe(10);

    store.dispose();
  });

  it('loads pinned stories for a specific peer when props.pinned is true', async() => {
    hoisted.storiesApi.getPinnedStories.mockResolvedValue({
      stories: [makeStory(11), makeStory(12)]
    });

    const store = createStoriesStore({peerId: 50, pinned: true});
    await store.actions.load();

    expect(hoisted.storiesApi.getPinnedStories).toHaveBeenCalledWith(50, 30, 0);
    expect(store.state.ready).toBe(true);
    expect(store.state.loaded).toBe(true);
    expect(store.state.peers[0].peerId).toBe(50);
    expect(store.state.peers[0].stories.map((s) => s.id)).toEqual([11, 12]);

    store.dispose();
  });

  it('paginates getAllStories using loadState and marks loaded when hasMore is false', async() => {
    hoisted.storiesApi.getAllStories
      .mockResolvedValueOnce({
        state: 'page-1',
        pFlags: {has_more: true},
        peer_stories: [{peerId: 1, maxReadId: 0, stories: [makeStory(1)]}]
      })
      .mockResolvedValueOnce({
        state: 'page-2',
        pFlags: {},
        peer_stories: [{peerId: 2, maxReadId: 0, stories: [makeStory(2)]}]
      });

    const store = createStoriesStore({});
    await store.actions.load();
    expect(store.state.loaded).toBe(false);
    expect(store.state.peers.map((p) => p.peerId)).toEqual([1]);

    await store.actions.load();
    expect(hoisted.storiesApi.getAllStories).toHaveBeenNthCalledWith(2, undefined, 'page-1', undefined);
    expect(store.state.loaded).toBe(true);
    expect(store.state.peers.map((p) => p.peerId)).toEqual([1, 2]);

    store.dispose();
  });

  it('never mutates frozen backend peer_stories objects or their stories arrays', async() => {
    const frozenStories = Object.freeze([Object.freeze(makeStory(1, 'a'))]);
    const frozenPeer = Object.freeze({
      peerId: 99,
      maxReadId: 0,
      stories: frozenStories
    });
    hoisted.storiesApi.getAllStories.mockResolvedValue(Object.freeze({
      state: 's1',
      pFlags: Object.freeze({}),
      peer_stories: Object.freeze([frozenPeer])
    }));

    const store = createStoriesStore({});
    await store.actions.load();

    hoisted.rootScope.emit('story_new', {peerId: 99, story: Object.freeze(makeStory(2, 'b'))});
    hoisted.rootScope.emit('story_update', {peerId: 99, story: Object.freeze(makeStory(1, 'a-edited'))});
    hoisted.rootScope.emit('story_deleted', {peerId: 99, id: 1});
    store.actions.resetIndexes();

    expect(frozenStories).toHaveLength(1);
    expect(frozenStories[0].caption).toBe('a');
    expect(frozenPeer.index).toBeUndefined();
    expect(store.state.peers[0].stories.map((s) => s.id)).toEqual([2]);

    store.dispose();
  });
});
