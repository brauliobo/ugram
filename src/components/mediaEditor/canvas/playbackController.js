import clamp from '@helpers/number/clamp';
import {ObjectURLScope, pinObjectURL} from '@helpers/objectUrl';
import {isMediaEditorEditableTarget} from '@components/mediaEditor/controller';

export const VIDEO_AVATAR_MAX_DURATION_SECONDS = 10;
export const VIDEO_MIN_TRIM_SECONDS = 0.5;

export function deriveVideoTrimLimits(duration, isVideoAvatarMode = false) {
  const safeDuration = Math.max(0, duration || 0);
  return {
    maxLength: safeDuration && isVideoAvatarMode ? Math.min(1, VIDEO_AVATAR_MAX_DURATION_SECONDS / safeDuration) : 1,
    minLength: safeDuration ? Math.min(1, VIDEO_MIN_TRIM_SECONDS / safeDuration) : 0
  };
}

export function formatVideoTrimDuration(normalizedDuration, duration) {
  const totalSeconds = Math.max(0, normalizedDuration * duration);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor(totalSeconds % 3600 / 60);
  const seconds = Math.floor(totalSeconds % 60);
  const quarters = Math.floor(totalSeconds % 1 * 4) * 25;
  const prefix = hours ? `${String(hours).padStart(2, '0')}:` : '';
  const fraction = totalSeconds < 10 && quarters ? `.${String(quarters).replace(/0$/, '')}` : '';
  return `${prefix}${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}${fraction}`;
}

export function createMediaEditorPlaybackController(options = {}) {
  const cancelAnimationFrame = options.cancelAnimationFrame || globalThis.cancelAnimationFrame?.bind(globalThis);
  const objectURLScope = options.objectURLScope || new ObjectURLScope();
  const pinURL = options.pinObjectURL || pinObjectURL;
  const requestAnimationFrame = options.requestAnimationFrame || globalThis.requestAnimationFrame?.bind(globalThis);
  const listeners = new Set();
  const cleanups = [];
  let disposed = false;
  let frameCallbackId;
  let animationFrameId;
  let video;
  let timelineAbort;
  let timelineCanvas;
  let unpin = () => {};
  let ownedSource;
  const initialCropStart = clamp(options.cropStart || 0, 0, 1);
  const initialCropEnd = clamp(options.cropEnd ?? 1, initialCropStart, 1);
  let state = {
    cropEnd: initialCropEnd,
    cropStart: initialCropStart,
    currentTime: clamp(options.currentTime || initialCropStart, initialCropStart, initialCropEnd),
    dragging: undefined,
    duration: Math.max(0, options.duration || 0),
    isPlaying: false,
    isVideoAvatarMode: !!options.isVideoAvatarMode,
    muted: !!options.muted,
    thumbnailPosition: clamp(options.thumbnailPosition || initialCropStart, initialCropStart, initialCropEnd)
  };

  const snapshot = () => ({...state, cropLength: state.cropEnd - state.cropStart});
  const notify = () => {
    if(disposed) return;
    const next = snapshot();
    listeners.forEach(listener => listener(next));
    options.onChange?.(next);
  };
  const stopFrameLoop = () => {
    if(frameCallbackId !== undefined && video?.cancelVideoFrameCallback) video.cancelVideoFrameCallback(frameCallbackId);
    if(animationFrameId !== undefined && cancelAnimationFrame) cancelAnimationFrame(animationFrameId);
    frameCallbackId = undefined;
    animationFrameId = undefined;
  };
  const drawFrame = () => options.onFrame?.(video, snapshot());
  const progress = () => {
    if(disposed || !video || !state.isPlaying) return;
    const normalized = video.duration ? video.currentTime / video.duration : 0;
    if(video.ended || video.paused || normalized >= state.cropEnd) {
      controller.pause();
      controller.seek(state.cropEnd);
      return;
    }
    state = {...state, currentTime: clamp(normalized, state.cropStart, state.cropEnd)};
    notify();
    if(requestAnimationFrame) animationFrameId = requestAnimationFrame(progress);
  };
  const videoFrame = () => {
    if(disposed || !video || !state.isPlaying) return;
    drawFrame();
    frameCallbackId = video.requestVideoFrameCallback(videoFrame);
  };
  const clampCrop = (cropStart, cropEnd, moving) => {
    const {maxLength, minLength} = deriveVideoTrimLimits(state.duration, options.isVideoAvatarMode);
    let start = clamp(cropStart, 0, 1);
    let end = clamp(cropEnd, 0, 1);
    if(moving === 'start') start = clamp(start, Math.max(0, end - maxLength), Math.max(0, end - minLength));
    else if(moving === 'end') end = clamp(end, Math.min(1, start + minLength), Math.min(1, start + maxLength));
    else {
      const length = clamp(end - start, minLength, maxLength);
      start = clamp(start, 0, 1 - length);
      end = start + length;
    }
    return [start, end];
  };

  const controller = {
    getState: snapshot,
    subscribe(listener) {
      if(disposed) return () => {};
      listeners.add(listener);
      listener(snapshot());
      return () => listeners.delete(listener);
    },
    bindVideo(element, source = options.source) {
      if(disposed || !element) return;
      video = element;
      if(source instanceof Blob) {
        ownedSource = objectURLScope.create(source);
        video.src = ownedSource;
      } else if(source) {
        unpin();
        unpin = pinURL(source);
        video.src = source;
      }
      video.muted = state.muted;
      const onDurationChange = () => {
        state = {...state, duration: Math.max(0, video.duration || state.duration)};
        const [cropStart, cropEnd] = clampCrop(state.cropStart, state.cropEnd, 'end');
        state = {
          ...state,
          cropEnd,
          cropStart,
          thumbnailPosition: clamp(state.thumbnailPosition, cropStart, cropEnd)
        };
        notify();
      };
      const onSeeked = () => drawFrame();
      const onEnded = () => {
        controller.pause();
        controller.seek(state.cropEnd);
      };
      video.addEventListener('durationchange', onDurationChange);
      video.addEventListener('loadedmetadata', onDurationChange);
      video.addEventListener('seeked', onSeeked);
      video.addEventListener('ended', onEnded);
      cleanups.push(() => {
        video?.removeEventListener('durationchange', onDurationChange);
        video?.removeEventListener('loadedmetadata', onDurationChange);
        video?.removeEventListener('seeked', onSeeked);
        video?.removeEventListener('ended', onEnded);
      });
      onDurationChange();
    },
    bindTimeline(canvas) {
      if(disposed || !canvas) return;
      timelineAbort?.abort();
      timelineAbort = new AbortController();
      timelineCanvas = canvas;
      options.onRenderTimeline?.({canvas, signal: timelineAbort.signal, video});
    },
    async play() {
      if(disposed || !video || state.isPlaying) return false;
      if(state.currentTime >= state.cropEnd) controller.seek(state.cropStart);
      state = {...state, isPlaying: true};
      notify();
      if(video.requestVideoFrameCallback) frameCallbackId = video.requestVideoFrameCallback(videoFrame);
      if(requestAnimationFrame) animationFrameId = requestAnimationFrame(progress);
      try {
        await video.play();
        return true;
      } catch(error) {
        controller.pause();
        options.onPlaybackError?.(error);
        return false;
      }
    },
    pause() {
      if(disposed || !video) return false;
      stopFrameLoop();
      video.pause();
      if(!state.isPlaying) return false;
      state = {...state, isPlaying: false};
      notify();
      return true;
    },
    toggle() {
      return state.isPlaying ? controller.pause() : controller.play();
    },
    seek(position) {
      if(disposed) return false;
      const currentTime = clamp(position, state.cropStart, state.cropEnd);
      state = {...state, currentTime};
      if(video && Number.isFinite(video.duration)) video.currentTime = currentTime * video.duration;
      notify();
      return true;
    },
    setMuted(muted) {
      if(disposed) return;
      state = {...state, muted: !!muted};
      if(video) video.muted = state.muted;
      notify();
    },
    setCrop(cropStart, cropEnd, moving) {
      if(disposed) return false;
      const next = clampCrop(cropStart, cropEnd, moving);
      const currentTime = clamp(state.currentTime, next[0], next[1]);
      state = {
        ...state,
        cropEnd: next[1],
        cropStart: next[0],
        currentTime,
        thumbnailPosition: clamp(state.thumbnailPosition, next[0], next[1])
      };
      if(video && Number.isFinite(video.duration)) video.currentTime = currentTime * video.duration;
      notify();
      return true;
    },
    setThumbnail(position) {
      if(disposed) return false;
      const thumbnailPosition = clamp(position, state.cropStart, state.cropEnd);
      if(thumbnailPosition === state.thumbnailPosition) return false;
      state = {...state, thumbnailPosition};
      notify();
      return true;
    },
    startScrub(kind) {
      if(disposed) return;
      controller.pause();
      state = {...state, dragging: kind};
      notify();
    },
    scrub(kind, position) {
      if(disposed) return false;
      if(kind === 'start') return controller.setCrop(position, state.cropEnd, 'start');
      if(kind === 'end') return controller.setCrop(state.cropStart, position, 'end');
      if(kind === 'window') {
        const length = state.cropEnd - state.cropStart;
        const start = clamp(position - length / 2, 0, 1 - length);
        return controller.setCrop(start, start + length, 'window');
      }
      return controller.seek(position);
    },
    endScrub() {
      if(disposed || !state.dragging) return;
      state = {...state, dragging: undefined};
      notify();
    },
    handleKeydown(event) {
      if(disposed || event.defaultPrevented || isMediaEditorEditableTarget(event.target)) return false;
      if(event.code !== 'Space' && event.key !== ' ') return false;
      event.preventDefault?.();
      void controller.toggle();
      return true;
    },
    start({keyboardTarget} = {}) {
      if(disposed || !keyboardTarget) return;
      const listener = event => controller.handleKeydown(event);
      keyboardTarget.addEventListener('keydown', listener);
      cleanups.push(() => keyboardTarget.removeEventListener('keydown', listener));
    },
    dispose() {
      if(disposed) return;
      disposed = true;
      stopFrameLoop();
      cleanups.splice(0).forEach(cleanup => cleanup());
      if(video) {
        video.pause();
        video.removeAttribute('src');
        video.load?.();
      }
      video = undefined;
      timelineAbort?.abort();
      timelineAbort = undefined;
      if(timelineCanvas) {
        timelineCanvas.width = 1;
        timelineCanvas.height = 1;
      }
      timelineCanvas = undefined;
      unpin();
      objectURLScope.dispose();
      ownedSource = undefined;
      listeners.clear();
      options.onDispose?.();
    }
  };

  return controller;
}
