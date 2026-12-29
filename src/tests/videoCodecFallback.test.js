import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {
  registerPlatformAdapter,
  resetPlatformAdapter
} from '@/ugram/platform';
import {
  attachVideoCodecFallback,
  buildTranscodeUrl,
  getEffectiveMediaCurrentTime,
  getEffectiveMediaDuration,
  isAudioOnlyVideoDecode,
  isUnsupportedVideoError
} from '@lib/mediaPlayer/parts/codecFallback';
import VideoPlayer from '@lib/mediaPlayer';

function createMockVideo({
  readyState = 0,
  videoWidth = 0,
  videoHeight = 0,
  duration = 2704,
  currentTime = 0,
  paused = false,
  autoplay = true,
  error = null
} = {}) {
  const host = document.createElement('div');
  const video = document.createElement('video');
  let srcValue = '';
  let readyStateVal = readyState;
  let widthVal = videoWidth;
  let heightVal = videoHeight;
  let durationVal = duration;
  let currentTimeVal = currentTime;
  let pausedVal = paused;
  let errorVal = error;

  Object.defineProperty(video, 'src', {
    configurable: true,
    get: () => srcValue,
    set: (next) => {
      srcValue = String(next || '');
    }
  });
  Object.defineProperty(video, 'readyState', {
    configurable: true,
    get: () => readyStateVal,
    set: (v) => {
      readyStateVal = v;
    }
  });
  Object.defineProperty(video, 'videoWidth', {
    configurable: true,
    get: () => widthVal,
    set: (v) => {
      widthVal = v;
    }
  });
  Object.defineProperty(video, 'videoHeight', {
    configurable: true,
    get: () => heightVal,
    set: (v) => {
      heightVal = v;
    }
  });
  Object.defineProperty(video, 'duration', {
    configurable: true,
    get: () => durationVal,
    set: (v) => {
      durationVal = v;
    }
  });
  Object.defineProperty(video, 'currentTime', {
    configurable: true,
    get: () => currentTimeVal,
    set: (v) => {
      currentTimeVal = v;
    }
  });
  Object.defineProperty(video, 'paused', {
    configurable: true,
    get: () => pausedVal,
    set: (v) => {
      pausedVal = v;
    }
  });
  Object.defineProperty(video, 'error', {
    configurable: true,
    get: () => errorVal,
    set: (v) => {
      errorVal = v;
    }
  });
  video.autoplay = autoplay;
  video.load = vi.fn();
  video.play = vi.fn(() => {
    pausedVal = false;
    return Promise.resolve();
  });
  video.pause = vi.fn(() => {
    pausedVal = true;
  });
  host.append(video);
  document.body.append(host);
  return {host, video};
}

function createMockMiddleware() {
  const cleanups = [];
  return {
    onClean(fn) {
      cleanups.push(fn);
    },
    destroy() {
      while(cleanups.length) {
        cleanups.pop()();
      }
    }
  };
}

async function flushMicrotasks() {
  for(let i = 0; i < 10; ++i) {
    await Promise.resolve();
  }
}

describe('Video codec live transcode fallback', () => {
  beforeEach(() => {
    resetPlatformAdapter();
  });

  afterEach(() => {
    resetPlatformAdapter();
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('correctly classifies audio-only decode, unsupported video errors, and builds transcode URLs', () => {
    expect(isAudioOnlyVideoDecode({readyState: 0, videoWidth: 0, videoHeight: 0})).toBe(false);
    expect(isAudioOnlyVideoDecode({readyState: 1, videoWidth: 0, videoHeight: 0})).toBe(true);
    expect(isAudioOnlyVideoDecode({readyState: 4, videoWidth: 1280, videoHeight: 720})).toBe(false);

    expect(isUnsupportedVideoError({error: {code: 3}})).toBe(true);
    expect(isUnsupportedVideoError({error: {code: 4}})).toBe(true);
    expect(isUnsupportedVideoError({error: {code: 2}})).toBe(false);
    expect(isUnsupportedVideoError({error: null})).toBe(false);

    expect(buildTranscodeUrl('http://127.0.0.1:42000/transcode/abc.mp4?token=xyz', 0))
      .toBe('http://127.0.0.1:42000/transcode/abc.mp4?token=xyz');
    expect(buildTranscodeUrl('http://127.0.0.1:42000/transcode/abc.mp4?token=xyz', 930))
      .toBe('http://127.0.0.1:42000/transcode/abc.mp4?token=xyz&t=930');
  });

  it('does NOT invoke transcoder for normal H.264 videos with decoded video dimensions', async() => {
    const mediaTranscode = {
      isAvailable: vi.fn(async() => true),
      createSession: vi.fn(async() => ({ok: true, sessionId: 's1', streamUrl: 'http://127.0.0.1:42000/transcode/s1.mp4?token=t'})),
      closeSession: vi.fn(async() => ({ok: true})),
      onRangeRequest: vi.fn(() => () => {})
    };
    registerPlatformAdapter({
      id: 'electron',
      os: 'linux',
      isNative: true,
      isDesktop: true,
      mediaTranscode
    });

    const {video} = createMockVideo({readyState: 0, videoWidth: 0, videoHeight: 0});
    const middleware = createMockMiddleware();
    const fallback = attachVideoCodecFallback({
      video,
      sourceUrl: 'stream/video.mp4',
      mimeType: 'video/mp4',
      fileSize: 102400,
      duration: 60,
      middleware
    });

    video.readyState = 4;
    video.videoWidth = 1280;
    video.videoHeight = 720;
    video.dispatchEvent(new Event('loadedmetadata'));
    await flushMicrotasks();

    expect(mediaTranscode.isAvailable).not.toHaveBeenCalled();
    expect(mediaTranscode.createSession).not.toHaveBeenCalled();
    expect(video._ugramTranscode).toBeUndefined();
    expect(fallback.isActive()).toBe(false);
    middleware.destroy();
  });

  it('activates live transcode on HEVC audio-only decode, serves Range chunks, supports seeking to 930s, and cleans up', async() => {
    let rangeListener = null;
    const unsubSpy = vi.fn(() => {
      rangeListener = null;
    });
    const mediaTranscode = {
      isAvailable: vi.fn(async() => true),
      createSession: vi.fn(async() => ({
        ok: true,
        sessionId: 'hevc-session-1',
        streamUrl: 'http://127.0.0.1:43210/transcode/hevc-session-1.mp4?token=tok123'
      })),
      closeSession: vi.fn(async() => ({ok: true})),
      onRangeRequest: vi.fn((fn) => {
        rangeListener = fn;
        return unsubSpy;
      })
    };
    registerPlatformAdapter({
      id: 'electron',
      os: 'linux',
      isNative: true,
      isDesktop: true,
      mediaTranscode
    });

    const uploadedChunks = [];
    const fetchMock = vi.fn(async(url, init = {}) => {
      if(url === 'stream/hevc_video.mp4') {
        expect(init.headers.Range).toBe('bytes=0-5');
        const bytes = new Uint8Array([10, 20, 30, 40, 50, 60]);
        return {
          ok: true,
          status: 206,
          headers: {
            get: (name) => name.toLowerCase() === 'content-range' ? 'bytes 0-5/50000' : null
          },
          arrayBuffer: async() => bytes.buffer
        };
      }
      if(String(url).startsWith('http://127.0.0.1:43210/chunk/')) {
        uploadedChunks.push({url, init});
        return {ok: true, status: 200};
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const {video} = createMockVideo({
      readyState: 0,
      videoWidth: 0,
      videoHeight: 0,
      duration: 2704,
      currentTime: 5,
      paused: false
    });
    const middleware = createMockMiddleware();
    const onTranscodeActive = vi.fn();

    const fallback = attachVideoCodecFallback({
      video,
      sourceUrl: 'stream/hevc_video.mp4',
      mimeType: 'video/mp4',
      fileSize: 50000,
      duration: 2704,
      middleware,
      onTranscodeActive
    });

    // Simulate Chromium decoding AAC audio with 0x0 video track
    video.readyState = 4;
    video.videoWidth = 0;
    video.videoHeight = 0;
    video.dispatchEvent(new Event('loadedmetadata'));
    await flushMicrotasks();

    expect(mediaTranscode.isAvailable).toHaveBeenCalledOnce();
    expect(mediaTranscode.createSession).toHaveBeenCalledWith({
      mimeType: 'video/mp4',
      fileSize: 50000,
      duration: 2704
    });
    expect(fallback.isActive()).toBe(true);
    expect(onTranscodeActive).toHaveBeenCalledOnce();
    expect(video.src).toBe('http://127.0.0.1:43210/transcode/hevc-session-1.mp4?token=tok123&t=5');
    expect(video.load).toHaveBeenCalledTimes(1);
    expect(video.play).toHaveBeenCalledTimes(1);
    expect(video._ugramTranscode).toBeTruthy();
    expect(video._ugramTranscode.duration).toBe(2704);
    expect(video._ugramTranscode.baseTime).toBe(5);

    // Fragmented MP4 reports Infinity duration, but VideoPlayer + effective helpers show full 45:04 duration
    video.duration = Infinity;
    video.currentTime = 12;
    expect(getEffectiveMediaDuration(video)).toBe(2704);
    expect(getEffectiveMediaCurrentTime(video)).toBe(17);

    const player = new VideoPlayer({video, play: false});
    expect(player.timeDuration.textContent).toBe('45:04');
    video.dispatchEvent(new Event('timeupdate'));
    expect(player.timeElapsed.textContent).toBe('0:17');

    // Main process asks for byte range -> renderer fetches from sourceUrl and POSTs to uploadUrl
    expect(typeof rangeListener).toBe('function');
    rangeListener({
      requestId: 'req-1',
      sessionId: 'hevc-session-1',
      start: 0,
      end: 5,
      uploadUrl: 'http://127.0.0.1:43210/chunk/req-1?token=tok123'
    });
    await flushMicrotasks();

    expect(uploadedChunks).toHaveLength(1);
    expect(uploadedChunks[0].init.method).toBe('POST');
    expect(uploadedChunks[0].init.headers['X-Total-Size']).toBe('50000');
    expect(uploadedChunks[0].init.headers['X-Status']).toBe('206');
    expect(new Uint8Array(uploadedChunks[0].init.body)).toEqual(new Uint8Array([10, 20, 30, 40, 50, 60]));

    // Seeking to 930s updates ?t=930 and baseTime
    video._ugramTranscode.seekTo(930);
    expect(video._ugramTranscode.baseTime).toBe(930);
    expect(video.src).toBe('http://127.0.0.1:43210/transcode/hevc-session-1.mp4?token=tok123&t=930');
    expect(video.load).toHaveBeenCalledTimes(2);

    video.currentTime = 4;
    video.dispatchEvent(new Event('timeupdate'));
    expect(player.timeElapsed.textContent).toBe('15:34');

    // Middleware cleanup unsubscribes, removes controller, and closes session
    player.cleanup();
    middleware.destroy();
    expect(unsubSpy).toHaveBeenCalledOnce();
    expect(mediaTranscode.closeSession).toHaveBeenCalledWith('hevc-session-1');
    expect(video._ugramTranscode).toBeUndefined();
    expect(fallback.isActive()).toBe(false);
  });

  it('gracefully no-ops when ffmpeg is unavailable and invokes onFallbackFailed on media errors', async() => {
    const mediaTranscode = {
      isAvailable: vi.fn(async() => false),
      createSession: vi.fn(),
      closeSession: vi.fn(),
      onRangeRequest: vi.fn(() => () => {})
    };
    registerPlatformAdapter({
      id: 'electron',
      os: 'linux',
      isNative: true,
      isDesktop: true,
      mediaTranscode
    });

    const {video} = createMockVideo({
      readyState: 0,
      videoWidth: 0,
      videoHeight: 0,
      error: {code: 4, message: 'MEDIA_ERR_SRC_NOT_SUPPORTED'}
    });
    const middleware = createMockMiddleware();
    const onFallbackFailed = vi.fn();

    attachVideoCodecFallback({
      video,
      sourceUrl: 'stream/unsupported.mkv',
      mimeType: 'video/x-matroska',
      fileSize: 10000,
      duration: 30,
      middleware,
      onFallbackFailed
    });

    video.dispatchEvent(new Event('error'));
    // Immediately flagged while checking availability so premature toast is suppressed
    expect(video._ugramTranscoding).toBe(true);

    await flushMicrotasks();

    expect(mediaTranscode.isAvailable).toHaveBeenCalledOnce();
    expect(mediaTranscode.createSession).not.toHaveBeenCalled();
    expect(video._ugramTranscoding).toBe(false);
    expect(onFallbackFailed).toHaveBeenCalledOnce();
    middleware.destroy();
  });
});
