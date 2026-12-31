import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import idleController from '@helpers/idleController';
import {
  applyIdleSuspensionState,
  canPlayVideoNow,
  pauseVideosInContainer,
  resumeVideosInContainer
} from '@helpers/idleSuspension';
import safePlay from '@helpers/dom/safePlay';
import {
  clearRenderInterval,
  offscreenRenderers,
  setCustomEmojiIdleSuspended,
  setRenderInterval,
  syncedPlayers
} from '@lib/customEmoji/renderer/state';

function createMockVideo({
  paused = false,
  loop = true,
  autoplay = true,
  inViewport = true,
  className = 'media-sticker'
} = {}) {
  const video = document.createElement('video');
  video.className = className;
  video.loop = loop;
  video.autoplay = autoplay;
  let isPaused = paused;
  Object.defineProperty(video, 'paused', {
    configurable: true,
    get: () => isPaused
  });
  video.pause = vi.fn(() => {
    isPaused = true;
  });
  video.play = vi.fn(() => {
    isPaused = false;
    return Promise.resolve();
  });
  video.getBoundingClientRect = () => inViewport ?
    {left: 10, top: 10, width: 100, height: 100, right: 110, bottom: 110} :
    {left: 10, top: -500, width: 100, height: 100, right: 110, bottom: -400};
  return video;
}

describe('idle CPU and focus-only video suspension', () => {
  beforeEach(() => {
    document.documentElement.classList.remove('is-window-idle');
    document.body.innerHTML = '';
    setCustomEmojiIdleSuspended(false);
    clearRenderInterval();
    idleController.isIdle = false;
  });

  afterEach(() => {
    document.documentElement.classList.remove('is-window-idle');
    document.body.innerHTML = '';
    setCustomEmojiIdleSuspended(false);
    clearRenderInterval();
    offscreenRenderers.clear();
    syncedPlayers.clear();
    idleController.isIdle = false;
  });

  it('toggles html.is-window-idle and pauses/resumes only focused visible videos', () => {
    const activeChat = document.createElement('div');
    activeChat.className = 'chat active';
    const visibleVideo = createMockVideo({inViewport: true});
    const offscreenVideo = createMockVideo({inViewport: false});
    activeChat.append(visibleVideo, offscreenVideo);

    const parkedChat = document.createElement('div');
    parkedChat.className = 'chat is-warm-parked';
    const parkedVideo = createMockVideo({inViewport: true});
    parkedChat.append(parkedVideo);

    document.body.append(activeChat, parkedChat);

    // Going idle sets root class and pauses every playing video
    idleController.isIdle = true;
    applyIdleSuspensionState(true);
    expect(document.documentElement.classList.contains('is-window-idle')).toBe(true);
    expect(visibleVideo.pause).toHaveBeenCalledTimes(1);
    expect(offscreenVideo.pause).toHaveBeenCalledTimes(1);
    expect(parkedVideo.pause).toHaveBeenCalledTimes(1);
    expect(visibleVideo.dataset.ugramIdlePaused).toBe('1');
    expect(canPlayVideoNow(visibleVideo)).toBe(false);

    // Returning to focus removes root class and resumes ONLY the active visible video
    idleController.isIdle = false;
    applyIdleSuspensionState(false);
    expect(document.documentElement.classList.contains('is-window-idle')).toBe(false);
    expect(visibleVideo.play).toHaveBeenCalledTimes(1);
    expect(offscreenVideo.play).not.toHaveBeenCalled();
    expect(parkedVideo.play).not.toHaveBeenCalled();
  });

  it('blocks safePlay on videos when window is unfocused or inside a parked chat', () => {
    const parkedChat = document.createElement('div');
    parkedChat.className = 'chat is-warm-parked';
    const parkedVideo = createMockVideo({paused: true});
    parkedChat.append(parkedVideo);
    document.body.append(parkedChat);

    idleController.isIdle = false;
    safePlay(parkedVideo);
    expect(parkedVideo.play).not.toHaveBeenCalled();
    expect(parkedVideo.dataset.ugramIdlePaused).toBe('1');

    // Moving to active chat while window is unfocused still blocks play
    parkedChat.className = 'chat active';
    idleController.isIdle = true;
    safePlay(parkedVideo);
    expect(parkedVideo.play).not.toHaveBeenCalled();

    // Window focused + active chat allows play
    idleController.isIdle = false;
    safePlay(parkedVideo);
    expect(parkedVideo.play).toHaveBeenCalledTimes(1);
  });

  it('resumes currentTime on window/scroll pause but restarts from 0 on chat switch', () => {
    const chat = document.createElement('div');
    chat.className = 'chat active';
    const video = createMockVideo({paused: false, inViewport: true});
    video.currentTime = 4.25;
    chat.append(video);
    document.body.append(chat);

    // Window blur / scroll pause preserves currentTime so playback resumes in place
    expect(pauseVideosInContainer(chat)).toBe(1);
    expect(video.paused).toBe(true);
    expect(video.currentTime).toBe(4.25);

    expect(resumeVideosInContainer(chat)).toBe(1);
    expect(video.paused).toBe(false);
    expect(video.currentTime).toBe(4.25);

    // Chat switch (`resetTime: true`) parks chat and restarts video from 0
    chat.classList.remove('active');
    chat.classList.add('is-warm-parked');
    expect(pauseVideosInContainer(chat, {resetTime: true})).toBe(1);
    expect(video.paused).toBe(true);
    expect(video.currentTime).toBe(0);

    // While still parked, resumeVideosInContainer does nothing
    expect(resumeVideosInContainer(chat)).toBe(0);

    // Once active again (and window focused), visible video restarts from 0
    chat.classList.remove('is-warm-parked');
    chat.classList.add('active');
    expect(resumeVideosInContainer(chat)).toBe(1);
    expect(video.paused).toBe(false);
    expect(video.currentTime).toBe(0);
  });

  it('suspends CustomEmojiRenderer 60Hz interval and offscreen renderers when idle', () => {
    const setSuspended = vi.fn();
    const updateSuspended = vi.fn();
    offscreenRenderers.set(1, {setSuspended, updateSuspended});
    syncedPlayers.set('k1', {});

    const setIntervalSpy = vi.spyOn(window, 'setInterval');
    const clearIntervalSpy = vi.spyOn(window, 'clearInterval');
    try {
      setRenderInterval();
      expect(setIntervalSpy).toHaveBeenCalledTimes(1);

      setCustomEmojiIdleSuspended(true);
      expect(clearIntervalSpy).toHaveBeenCalled();
      expect(setSuspended).toHaveBeenCalledWith(true);

      // Calling setRenderInterval while idle must not restart the 60Hz loop
      const callsBefore = setIntervalSpy.mock.calls.length;
      setRenderInterval();
      expect(setIntervalSpy.mock.calls.length).toBe(callsBefore);

      // Resuming re-enables offscreen renderers and restarts interval
      setCustomEmojiIdleSuspended(false);
      expect(updateSuspended).toHaveBeenCalledTimes(1);
      expect(setIntervalSpy.mock.calls.length).toBe(callsBefore + 1);
    } finally {
      setIntervalSpy.mockRestore();
      clearIntervalSpy.mockRestore();
    }
  });
});
