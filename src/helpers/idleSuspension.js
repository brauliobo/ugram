import idleController from '@helpers/idleController';
import {setCustomEmojiIdleSuspended} from '@lib/customEmoji/renderer/state';

let installed = false;

export function isVideoInActivePip(video) {
  if(!video || typeof document === 'undefined') {
    return false;
  }
  return document.pictureInPictureElement === video;
}

export function isElementInPassiveChatlist(element) {
  if(!element || typeof element.closest !== 'function') {
    return false;
  }
  return Boolean(element.closest('.chatlist-chat, .dialog-recent-topic, .folders-sidebar'));
}

export function isElementInInactiveChat(element) {
  if(!element || typeof element.closest !== 'function') {
    return false;
  }
  if(element.closest('.is-warm-parked')) {
    return true;
  }
  const chatEl = element.closest('.chat');
  if(chatEl && !chatEl.classList.contains('active')) {
    return true;
  }
  return false;
}

  const isElementVisuallyVisible = (element) => {
    if(!element || !element.isConnected || typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') {
      return Boolean(element?.isConnected);
    }
    try {
      const style = window.getComputedStyle(element);
      if(style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') {
        return false;
      }
      if(style.opacity !== '' && parseFloat(style.opacity) === 0) {
        return false;
      }
    } catch(_err) {}
    return true;
  };

export function hasPlayableMediaSource(video) {
  if(!video) {
    return false;
  }
  return Boolean(video.currentSrc || video.src || video.srcObject || video.querySelector?.('source[src]'));
}

export function isElementInViewport(element) {
  if(!isElementVisuallyVisible(element) || typeof element.getBoundingClientRect !== 'function') {
    return false;
  }
  const rect = element.getBoundingClientRect();
  if(!rect || rect.width <= 0 || rect.height <= 0) {
    return false;
  }
  const winH = typeof window !== 'undefined' ? window.innerHeight : 0;
  const winW = typeof window !== 'undefined' ? window.innerWidth : 0;
  if(!winH || !winW) {
    return true;
  }
  return rect.bottom > 0 && rect.top < winH && rect.right > 0 && rect.left < winW;
}

/**
 * Videos may only play when the window & chat are focused and the element is
 * visually visible inside an active chat (or actively popped into Picture-in-Picture).
 */
export function canPlayVideoNow(video, {checkViewport = false} = {}) {
  if(!video) {
    return false;
  }
  if(isVideoInActivePip(video)) {
    return true;
  }
  if(!video.isConnected || idleController.isIdle || isElementInInactiveChat(video) || isElementInPassiveChatlist(video) || !isElementVisuallyVisible(video)) {
    return false;
  }
  if(checkViewport && !isElementInViewport(video)) {
    return false;
  }
  return true;
}

function shouldAutoResumeVideo(video) {
  if(!hasPlayableMediaSource(video) || video.classList?.contains('video-recording-preview')) {
    return false;
  }
  return Boolean(
    video.autoplay ||
    video.loop ||
    video.classList?.contains('media-sticker') ||
    video.classList?.contains('emoji-video') ||
    video.classList?.contains('avatar-video')
  );
}

/**
 * Single centralized gate for pausing/deferring a video that is not allowed to
 * play right now (window unfocused/hidden or inside a parked/inactive chat).
 */
export function deferVideoPlayback(video, {resetTime = false} = {}) {
  if(!video || isVideoInActivePip(video)) {
    return false;
  }
  if(shouldAutoResumeVideo(video)) {
    video.dataset.ugramIdlePaused = '1';
  }
  let didPause = false;
  if(!video.paused) {
    try {
      video.pause();
      didPause = true;
    } catch(_err) {}
  }
  if(resetTime && video.currentTime > 0) {
    try {
      video.currentTime = 0;
    } catch(_err) {}
  }
  return didPause;
}

export function pauseVideosInContainer(root = typeof document !== 'undefined' ? document : null, {resetTime = false} = {}) {
  if(!root || typeof root.querySelectorAll !== 'function') {
    return 0;
  }
  let pausedCount = 0;
  for(const video of root.querySelectorAll('video')) {
    if(deferVideoPlayback(video, {resetTime})) {
      pausedCount++;
    }
  }
  if(resetTime) {
    for(const renderer of root.querySelectorAll('.custom-emoji-renderer')) {
      renderer.lastPausedVideo = undefined;
    }
  }
  return pausedCount;
}

export function resumeVideosInContainer(root = typeof document !== 'undefined' ? document : null) {
  if(!root || idleController.isIdle || typeof root.querySelectorAll !== 'function') {
    return 0;
  }
  let resumedCount = 0;
  const videos = root.querySelectorAll('video[data-ugram-idle-paused="1"]');
  for(const video of videos) {
    if(!canPlayVideoNow(video, {checkViewport: true})) {
      continue;
    }
    delete video.dataset.ugramIdlePaused;
    try {
      const promise = video.play();
      if(promise instanceof Promise) {
        promise.catch(() => {});
      }
      resumedCount++;
    } catch(_err) {}
  }
  return resumedCount;
}

/**
 * Single centralized lifecycle hook for parking / activating warm chat instances:
 * suspends or resumes both `animationIntersector` groups and container videos together.
 */
export function setChatMediaSuspended(chat, suspended, intersector) {
  if(!chat) {
    return;
  }
  const container = chat.container;
  if(suspended) {
    // Switching away from a chat pauses and restarts videos from 0 so returning
    // starts fresh, whereas scrolling or window blur preserves currentTime to resume.
    pauseVideosInContainer(container, {resetTime: true});
    chat.bubbles?.setChannelUpdatesSuspended?.(true);
    if(container && typeof container.querySelectorAll === 'function') {
      for(const renderer of container.querySelectorAll('custom-emoji-renderer-element')) {
        renderer.setSuspended?.(true);
      }
    }
    if(chat.animationGroup && intersector) {
      intersector.toggleIntersectionGroup(chat.animationGroup, true);
      intersector.checkAnimations(true, chat.animationGroup);
    }
    return;
  }
  if(chat.animationGroup && intersector) {
    intersector.toggleIntersectionGroup(chat.animationGroup, false);
  }
  chat.bubbles?.setChannelUpdatesSuspended?.(false);
  if(container && typeof container.querySelectorAll === 'function') {
    for(const renderer of container.querySelectorAll('custom-emoji-renderer-element')) {
      renderer.updateSuspended?.();
      renderer.markOffsetsDirty?.();
    }
  }
  resumeVideosInContainer(container);
}

export function applyIdleSuspensionState(idle) {
  const isIdle = Boolean(idle);
  if(typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.classList.toggle('is-window-idle', isIdle);
  }
  setCustomEmojiIdleSuspended(isIdle);
  if(isIdle) {
    pauseVideosInContainer(typeof document !== 'undefined' ? document : null);
  } else {
    resumeVideosInContainer(typeof document !== 'undefined' ? document : null);
  }
}

export function installIdleSuspension() {
  if(installed || typeof document === 'undefined') {
    return;
  }
  installed = true;

  // Enforce "videos only play on window/chat focus, if visible" (and never inside passive
  // chatlist rows / topic icons) for any video that tries to autoplay — listen on both
  // `play` and `playing` so videos created with `autoplay` before DOM insertion are also caught.
  const onVideoPlayAttempt = (event) => {
    const target = event.target;
    if(!(target instanceof HTMLVideoElement)) {
      return;
    }
    if(!canPlayVideoNow(target)) {
      deferVideoPlayback(target);
    }
  };
  document.addEventListener('play', onVideoPlayAttempt, true);
  document.addEventListener('playing', onVideoPlayAttempt, true);

  idleController.addEventListener('change', (idle) => {
    applyIdleSuspensionState(idle);
  });

  applyIdleSuspensionState(idleController.isIdle);
}
