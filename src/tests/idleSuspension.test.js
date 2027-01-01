import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import idleController, {IdleController, isMultimodalStateBackgrounded} from '@helpers/idleController';
import {
  applyIdleSuspensionState,
  canPlayVideoNow,
  installIdleSuspension,
  pauseVideosInContainer,
  resumeVideosInContainer
} from '@helpers/idleSuspension';
import safePlay from '@helpers/dom/safePlay';
import {
  clearRenderInterval,
  emojiRenderers,
  offscreenRenderers,
  renderEmojis,
  setCustomEmojiIdleSuspended,
  setRenderInterval,
  syncSyncedPlayerPlayback,
  syncedPlayers
} from '@lib/customEmoji/renderer/state';

function createMockVideo({
  paused = false,
  loop = true,
  autoplay = true,
  inViewport = true,
  src = 'blob:https://example.test/sticker-1',
  className = 'media-sticker'
} = {}) {
  const video = document.createElement('video');
  video.className = className;
  video.loop = loop;
  video.autoplay = autoplay;
  if(src) {
    video.src = src;
  }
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
    emojiRenderers.clear();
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

  it('blocks hidden or sourceless video-recording-preview elements and skips 60Hz interval when only offscreen emoji renderers exist', () => {
    const stage = document.createElement('div');
    stage.style.visibility = 'hidden';
    const previewVideo = createMockVideo({paused: true, src: '', className: 'video-recording-preview'});
    stage.append(previewVideo);
    document.body.append(stage);

    expect(canPlayVideoNow(previewVideo)).toBe(false);
    safePlay(previewVideo);
    expect(previewVideo.play).not.toHaveBeenCalled();
    expect(previewVideo.dataset.ugramIdlePaused).toBeUndefined();

    // Offscreen-only emoji renderers should not start a 60Hz setInterval(renderEmojis) loop
    emojiRenderers.add({isConnected: true, offscreen: true, checkForAnyFrame: () => false});
    const setIntervalSpy = vi.spyOn(window, 'setInterval');
    try {
      setRenderInterval();
      const emojiTimerCalls = setIntervalSpy.mock.calls.filter(([fn]) => fn === renderEmojis);
      expect(emojiTimerCalls).toHaveLength(0);
    } finally {
      setIntervalSpy.mockRestore();
    }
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

  it('pauses synced custom-emoji players when no connected element is playing or when idle', () => {
    const mockPlayer = {
      paused: false,
      play: vi.fn(function() {
        this.paused = false;
      }),
      pause: vi.fn(function() {
        this.paused = true;
      })
    };
    const connectedEl = document.createElement('span');
    connectedEl.paused = false;
    document.body.append(connectedEl);

    const detachedEl = document.createElement('span');
    detachedEl.paused = false;

    const syncedPlayer = {
      player: mockPlayer,
      middlewares: new Set([{}, {}, {}]),
      pausedElements: new Set(),
      playingElements: new Set([detachedEl])
    };
    syncedPlayers.set('doc-1', syncedPlayer);

    // Only a detached element is in playingElements -> pruned and player paused
    syncSyncedPlayerPlayback(syncedPlayer);
    expect(mockPlayer.pause).toHaveBeenCalledTimes(1);
    expect(mockPlayer.paused).toBe(true);
    expect(syncedPlayer.playingElements.size).toBe(0);

    // Adding a connected playing element starts playback when focused
    syncedPlayer.playingElements.add(connectedEl);
    syncSyncedPlayerPlayback(syncedPlayer);
    expect(mockPlayer.play).toHaveBeenCalledTimes(1);
    expect(mockPlayer.paused).toBe(false);

    // Going idle suspends the synced player immediately
    setCustomEmojiIdleSuspended(true);
    expect(mockPlayer.paused).toBe(true);

    // Leaving idle resumes only if connected playing element still exists
    setCustomEmojiIdleSuspended(false);
    expect(mockPlayer.paused).toBe(false);
  });

  it('marks inactive Telegram account views as backgrounded in multimodal state', () => {
    const state = {
      isolatedShell: true,
      windowVisible: true,
      windowFocused: true,
      activeMode: 'telegram',
      overlayVisible: false,
      accounts: {
        telegram: {activeAccountNumber: 1, activeAccountId: '1'}
      }
    };
    expect(isMultimodalStateBackgrounded(state, 1)).toBe(false);
    expect(isMultimodalStateBackgrounded(state, 2)).toBe(true);
  });

  it('auto-idles an open focused window after inactivity unless non-looping/unmuted media is playing, and wakes on input', () => {
    vi.useFakeTimers();
    const ctrl = new IdleController({
      win: window,
      multimodal: null,
      autoBindAppWindow: false,
      inactivityTimeoutMs: 5000
    });
    try {
      ctrl.isIdle = false;
      expect(ctrl.isIdle).toBe(false);

      // Non-looping playing video prevents open-window auto-idle
      const playingMovie = createMockVideo({paused: false, loop: false});
      document.body.append(playingMovie);
      vi.advanceTimersByTime(6000);
      expect(ctrl.isIdle).toBe(false);

      // Once movie pauses, 5s of zero input transitions open window to idle
      playingMovie.pause();
      vi.advanceTimersByTime(5500);
      expect(ctrl.isIdle).toBe(true);

      // Periodic multimodal stateChanged broadcasts (unread/title updates) must NOT wake inactivity idle
      vi.spyOn(document, 'hasFocus').mockReturnValue(true);
      ctrl.applyHostState({
        isolatedShell: true,
        windowVisible: true,
        windowFocused: true,
        activeMode: 'telegram',
        overlayVisible: false,
        accounts: {telegram: {activeAccountNumber: 1}}
      });
      expect(ctrl.isIdle).toBe(true);

      // First keyboard/pointer interaction wakes immediately when window is foreground
      window.dispatchEvent(new KeyboardEvent('keydown', {key: 'a'}));
      expect(ctrl.isIdle).toBe(false);
    } finally {
      ctrl.dispose();
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  });

  it('blocks live video playback inside passive chatlist rows and recent forum topics', () => {
    const row = document.createElement('li');
    row.className = 'chatlist-chat';
    const topic = document.createElement('span');
    topic.className = 'dialog-recent-topic';
    const topicVideo = createMockVideo({paused: true, inViewport: true});
    topic.append(topicVideo);
    row.append(topic);
    document.body.append(row);

    idleController.isIdle = false;
    expect(canPlayVideoNow(topicVideo)).toBe(false);
    safePlay(topicVideo);
    expect(topicVideo.play).not.toHaveBeenCalled();

    // Even if an autoplay video starts playing before DOM attachment, `playing` capture pauses it
    installIdleSuspension();
    const autoplayTopicVideo = createMockVideo({paused: false, inViewport: true});
    topic.append(autoplayTopicVideo);
    autoplayTopicVideo.dispatchEvent(new Event('playing'));
    expect(autoplayTopicVideo.pause).toHaveBeenCalledTimes(1);
  });

  it('forwards onlyThumb from wrapCustomEmoji into CustomEmojiRenderer.add', async() => {
    const {default: wrapCustomEmoji} = await import('@components/wrappers/customEmoji');
    const {CustomEmojiRendererElement} = await import('@lib/customEmoji/renderer');
    const addSpy = vi.spyOn(CustomEmojiRendererElement.prototype, 'add').mockReturnValue(Promise.resolve());
    try {
      wrapCustomEmoji({docIds: ['5373001317042101552'], onlyThumb: true});
      expect(addSpy).toHaveBeenCalledTimes(1);
      expect(addSpy.mock.calls[0][0].onlyThumb).toBe(true);
    } finally {
      addSpy.mockRestore();
    }
  });
});
