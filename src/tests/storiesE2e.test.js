import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {nextTick} from 'vue';

const {wrapPhotoMock, wrapVideoMock, toastNewMock} = vi.hoisted(() => ({
  wrapPhotoMock: vi.fn(),
  wrapVideoMock: vi.fn(),
  toastNewMock: vi.fn()
}));

vi.mock('@components/wrappers/photo', () => ({
  default: (...args) => wrapPhotoMock(...args)
}));
vi.mock('@components/wrappers/video', () => ({
  default: (...args) => wrapVideoMock(...args)
}));
vi.mock('@components/toast', () => ({
  toastNew: (...args) => toastNewMock(...args)
}));

import {createStoriesViewerWithPeer} from '@components/stories/viewer';
import {mockBackend} from '@/tests/helpers/mockBackend';

async function flushUi(rounds = 6) {
  for(let i = 0; i < rounds; i++) {
    await Promise.resolve();
    await nextTick();
  }
}

function makePhotoStory(id, {caption = '', out = false, date = 1798740000} = {}) {
  return {
    _: 'storyItem',
    id,
    date,
    caption,
    pFlags: out ? {out: true} : {},
    media: {
      _: 'messageMediaPhoto',
      photo: {
        _: 'photo',
        id: 1000 + id,
        sizes: [{_: 'photoSize', type: 'y', w: 720, h: 1280}]
      }
    }
  };
}

function makeVideoStory(id, {caption = 'Video story', out = false, date = 1798740100} = {}) {
  return {
    _: 'storyItem',
    id,
    date,
    caption,
    pFlags: out ? {out: true} : {},
    media: {
      _: 'messageMediaDocument',
      document: {
        _: 'document',
        id: 2000 + id,
        mime_type: 'video/mp4',
        size: 123456,
        thumbs: []
      }
    }
  };
}

function makeSkippedStory(id, date = 1798740200) {
  return {
    _: 'storyItemSkipped',
    id,
    date,
    pFlags: {}
  };
}

describe('Stories viewer mocked-API E2E flows (notification click, skipped hydration, video, errors, viewers)', () => {
  let activeHandle;

  beforeEach(() => {
    document.body.innerHTML = '';
    toastNewMock.mockReset();
    wrapPhotoMock.mockReset();
    wrapVideoMock.mockReset();

    wrapPhotoMock.mockImplementation(async({container, photo}) => {
      const img = document.createElement('img');
      img.className = 'media-photo';
      img.src = `blob:https://ugram.test/story-photo-${photo.id}`;
      container.append(img);
      return {
        images: {thumb: img, full: img},
        loadPromises: {thumb: Promise.resolve(), full: Promise.resolve()}
      };
    });

    wrapVideoMock.mockImplementation(async({container, doc}) => {
      const video = document.createElement('video');
      video.className = 'media-video';
      video.src = `blob:https://ugram.test/story-video-${doc.id}`;
      let isPaused = true;
      Object.defineProperty(video, 'paused', {configurable: true, get: () => isPaused});
      video.play = vi.fn(() => {
        isPaused = false;
        return Promise.resolve();
      });
      video.pause = vi.fn(() => {
        isPaused = true;
      });
      container.append(video);
      return {
        video,
        thumb: null,
        loadPromise: Promise.resolve()
      };
    });
  });

  afterEach(() => {
    activeHandle?.dispose?.();
    activeHandle = undefined;
    document.body.innerHTML = '';
  });

  it('opens a story from a notification click, hydrates skipped neighbors, renders media, and marks read', async() => {
    const story1 = makePhotoStory(10, {caption: 'First story'});
    const story2 = makePhotoStory(20, {caption: 'Notified story'});
    const story3Full = makePhotoStory(30, {caption: 'Hydrated third story'});
    const readStories = vi.fn(async() => true);
    const getStoryById = vi.fn(async(_peerId, id) => {
      if(id === 20) return story2;
      if(id === 30) return story3Full;
      return story1;
    });
    const managers = ((__m) => { mockBackend({stories: {...__m.appStoriesManager, ...(__m.appStoriesManager?.report ? {reportStory: __m.appStoriesManager.report} : {}), ...(__m.appStoriesManager?.togglePinned ? {togglePinnedStory: __m.appStoriesManager.togglePinned} : {}), ...(__m.appStoriesManager?.togglePinnedToTop ? {toggleStoryPinnedToTop: __m.appStoriesManager.togglePinnedToTop} : {})}, peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}}); return __m; })({
      appStoriesManager: {
        getPeerStories: vi.fn(async() => ({
          max_read_id: 10,
          stories: [story1, makeSkippedStory(20), makeSkippedStory(30)]
        })),
        getStoryById,
        readStories
      },
      appPeersManager: {
        getPeer: vi.fn(async() => ({_: 'user', id: 501, first_name: 'Maria', last_name: 'Silva'}))
      }
    });

    // Simulate clicking a story notification for peerId=501, storyId=20
    activeHandle = await createStoriesViewerWithPeer({peerId: 501, id: 20, managers});
    expect(activeHandle).toBeTruthy();
    await flushUi();

    const viewer = document.querySelector('[data-testid="story-viewer"]');
    expect(viewer).not.toBeNull();
    expect(viewer.querySelector('[data-testid="story-viewer-counter"]')?.textContent?.trim()).toBe('2 / 3');
    expect(viewer.querySelector('[data-testid="story-viewer-author"]')?.textContent?.trim()).toBe('Maria Silva');
    expect(viewer.querySelector('[data-testid="story-viewer-caption"]')?.textContent?.trim()).toBe('Notified story');
    expect(viewer.querySelectorAll('.story-viewer-progress-segment')).toHaveLength(3);

    const img = viewer.querySelector('[data-testid="story-viewer-media-slot"] img.media-photo');
    expect(img).not.toBeNull();
    expect(img.src).toContain('story-photo-1020');
    expect(readStories).toHaveBeenCalledWith(501, 20);

    // Navigate right to story #30 (which was storyItemSkipped) -> hydrates automatically and renders media
    viewer.querySelector('[data-testid="story-viewer-next"]').click();
    await flushUi();

    expect(getStoryById).toHaveBeenCalledWith(501, 30);
    expect(viewer.querySelector('[data-testid="story-viewer-counter"]')?.textContent?.trim()).toBe('3 / 3');
    expect(viewer.querySelector('[data-testid="story-viewer-caption"]')?.textContent?.trim()).toBe('Hydrated third story');
    const img3 = viewer.querySelector('[data-testid="story-viewer-media-slot"] img.media-photo');
    expect(img3?.src).toContain('story-photo-1030');
    expect(readStories).toHaveBeenCalledWith(501, 30);

    // Escape closes and cleans up DOM
    document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
    await flushUi();
    expect(document.querySelector('[data-testid="story-viewer"]')).toBeNull();
  });

  it('plays video stories and supports mute/unmute and pause/play controls', async() => {
    const vidStory = makeVideoStory(77, {caption: 'Clip caption'});
    const managers = ((__m) => { mockBackend({stories: {...__m.appStoriesManager, ...(__m.appStoriesManager?.report ? {reportStory: __m.appStoriesManager.report} : {}), ...(__m.appStoriesManager?.togglePinned ? {togglePinnedStory: __m.appStoriesManager.togglePinned} : {}), ...(__m.appStoriesManager?.togglePinnedToTop ? {toggleStoryPinnedToTop: __m.appStoriesManager.togglePinnedToTop} : {})}, peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}}); return __m; })({
      appStoriesManager: {
        getPeerStories: vi.fn(async() => ({max_read_id: 0, stories: [vidStory]})),
        getStoryById: vi.fn(async() => vidStory),
        readStories: vi.fn(async() => true)
      },
      appPeersManager: {
        getPeer: vi.fn(async() => ({_: 'user', id: 700, first_name: 'Carlos'}))
      }
    });

    activeHandle = await createStoriesViewerWithPeer({peerId: 700, id: 77, managers});
    await flushUi();

    const viewer = document.querySelector('[data-testid="story-viewer"]');
    const video = viewer.querySelector('[data-testid="story-viewer-media-slot"] video.media-video');
    expect(video).not.toBeNull();
    expect(video.play).toHaveBeenCalled();
    expect(video.muted).toBe(true);

    // Toggle unmute
    viewer.querySelector('[data-testid="story-viewer-mute"]').click();
    await flushUi();
    expect(video.muted).toBe(false);

    // Toggle pause & resume
    viewer.querySelector('[data-testid="story-viewer-pause"]').click();
    await flushUi();
    expect(video.pause).toHaveBeenCalled();
    viewer.querySelector('[data-testid="story-viewer-pause"]').click();
    await flushUi();
    expect(video.play.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('shows expired toast and does NOT open a black viewer when notified story is expired or deleted', async() => {
    const managers = ((__m) => { mockBackend({stories: {...__m.appStoriesManager, ...(__m.appStoriesManager?.report ? {reportStory: __m.appStoriesManager.report} : {}), ...(__m.appStoriesManager?.togglePinned ? {togglePinnedStory: __m.appStoriesManager.togglePinned} : {}), ...(__m.appStoriesManager?.togglePinnedToTop ? {toggleStoryPinnedToTop: __m.appStoriesManager.togglePinnedToTop} : {})}, peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}}); return __m; })({
      appStoriesManager: {
        getPeerStories: vi.fn(async() => ({max_read_id: 0, stories: []})),
        getStoryById: vi.fn(async() => undefined)
      },
      appPeersManager: {
        getPeer: vi.fn(async() => undefined)
      }
    });

    const handle = await createStoriesViewerWithPeer({peerId: 888, id: 999, managers});
    await flushUi();
    expect(handle).toBeUndefined();
    expect(toastNewMock).toHaveBeenCalledWith({langPackKey: 'Story.ExpiredToast'});
    expect(document.querySelector('[data-testid="story-viewer"]')).toBeNull();
  });

  it('shows error state with Retry on media failure (never black screen) and recovers on retry', async() => {
    let attempts = 0;
    wrapPhotoMock.mockImplementation(async({container, photo}) => {
      attempts++;
      if(attempts === 1) {
        throw new Error('NETWORK_FAIL');
      }
      const img = document.createElement('img');
      img.className = 'media-photo';
      img.src = `blob:https://ugram.test/retry-ok-${photo.id}`;
      container.append(img);
      return {
        images: {thumb: img, full: img},
        loadPromises: {thumb: Promise.resolve(), full: Promise.resolve()}
      };
    });

    const photoStory = makePhotoStory(55, {caption: 'Retry me'});
    const managers = ((__m) => { mockBackend({stories: {...__m.appStoriesManager, ...(__m.appStoriesManager?.report ? {reportStory: __m.appStoriesManager.report} : {}), ...(__m.appStoriesManager?.togglePinned ? {togglePinnedStory: __m.appStoriesManager.togglePinned} : {}), ...(__m.appStoriesManager?.togglePinnedToTop ? {toggleStoryPinnedToTop: __m.appStoriesManager.togglePinnedToTop} : {})}, peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}}); return __m; })({
      appStoriesManager: {
        getPeerStories: vi.fn(async() => ({max_read_id: 0, stories: [photoStory]})),
        getStoryById: vi.fn(async() => photoStory),
        readStories: vi.fn(async() => true)
      },
      appPeersManager: {
        getPeer: vi.fn(async() => ({_: 'user', id: 555, first_name: 'Ana'}))
      }
    });

    activeHandle = await createStoriesViewerWithPeer({peerId: 555, id: 55, managers});
    await flushUi();

    const viewer = document.querySelector('[data-testid="story-viewer"]');
    expect(viewer.querySelector('.story-viewer-state-overlay')).not.toBeNull();
    const retryBtn = viewer.querySelector('.story-viewer-state-overlay button');
    expect(retryBtn).not.toBeNull();

    retryBtn.click();
    await flushUi();

    expect(viewer.querySelector('.story-viewer-state-overlay')).toBeNull();
    expect(viewer.querySelector('[data-testid="story-viewer-media-slot"] img.media-photo')?.src).toContain('retry-ok-1055');
  });

  it('renders outgoing story viewers and reactions lists cleanly from mocked API', async() => {
    const ownStory = makePhotoStory(91, {caption: 'My story', out: true});
    const managers = ((__m) => { mockBackend({stories: {...__m.appStoriesManager, ...(__m.appStoriesManager?.report ? {reportStory: __m.appStoriesManager.report} : {}), ...(__m.appStoriesManager?.togglePinned ? {togglePinnedStory: __m.appStoriesManager.togglePinned} : {}), ...(__m.appStoriesManager?.togglePinnedToTop ? {toggleStoryPinnedToTop: __m.appStoriesManager.togglePinnedToTop} : {})}, peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}}); return __m; })({
      appStoriesManager: {
        getPeerStories: vi.fn(async() => ({max_read_id: 0, stories: [ownStory]})),
        getStoryById: vi.fn(async() => ownStory),
        getStoryViewsList: vi.fn(async() => ({
          count: 1,
          views: [{_: 'storyView', user_id: 301, date: 1798740500}]
        })),
        getStoryReactionsList: vi.fn(async() => ({
          count: 1,
          reactions: [{_: 'storyReaction', user_id: 301, date: 1798740510, reaction: {_: 'reactionEmoji', emoticon: '🔥'}}]
        }))
      },
      appPeersManager: {
        getPeer: vi.fn(async() => ({_: 'user', id: 301, first_name: 'Lucas'}))
      }
    });

    activeHandle = await createStoriesViewerWithPeer({peerId: 1, id: 91, managers});
    await flushUi();

    const viewer = document.querySelector('[data-testid="story-viewer"]');
    viewer.querySelector('[data-testid="story-viewer-viewers"]').click();
    await flushUi();
    expect(viewer.querySelector('[data-testid="story-viewer-viewers-panel"]')?.textContent).toContain('Lucas');

    viewer.querySelector('[data-testid="story-viewer-reactions"]').click();
    await flushUi();
    expect(viewer.querySelector('[data-testid="story-viewer-reactions-panel"]')?.textContent).toContain('🔥');
  });
});
