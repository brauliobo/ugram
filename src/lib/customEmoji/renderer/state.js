import animationIntersector from '@components/animationIntersector';
import LazyLoadQueue from '@components/lazyLoadQueue';
import customProperties from '@helpers/dom/customProperties';
import idleController from '@helpers/idleController';
import compositorMessagePort from '@lib/customEmoji/compositorMessagePort';
import {hostEvents, HOST_EVENTS} from '@/host';
import {CUSTOM_EMOJI_FRAME_INTERVAL} from '@lib/customEmoji/constants';

export const globalLazyLoadQueue = new LazyLoadQueue();
export const CUSTOM_EMOJI_INSTANT_PLAY = true; // do not wait for animationIntersector

export const isAnyElementVisible = (elements) => {
  for(const element of elements) {
    if(animationIntersector.isVisible(element)) {
      return true;
    }
  }
  return false;
};

export const hasRasterThumbPlaceholder = (elements) => {
  for(const element of elements) {
    return !!element.querySelector?.('img');
  }
  return false;
};

let emojiRenderInterval;
let emojiRenderRaf = 0;
let idleSuspended = false;
export const emojiRenderers = new Set();
export const syncedPlayers = new Map();
export const syncedPlayersFrames = new Map();
export const elementsFadeInStartTimes = new WeakMap();
let nextRendererId = 0;
export const offscreenRenderers = new Map();

export function getNextRendererId() {
  return ++nextRendererId;
}

// Placeholder-clear parity with the legacy render() path: clear the layout children once
// the compositor reports the group is fully faded in (fired immediately when the fade was
// skipped/disabled), so the thumb never lingers past the moment the canvas fully covers it.
compositorMessagePort.addEventListener('groupPainted', ({rendererId, groupId}) => {
  const renderer = offscreenRenderers.get(rendererId);
  const elements = renderer?.customEmojis.get(groupId);
  if(!elements || !renderer.isConnected || renderer.clearedElements.has(elements)) {
    return;
  }
  renderer.clearPlaceholders(elements);
});

// CSS-var resolution is not reactive to theme swaps - re-resolve and re-ship the color.
hostEvents.on(HOST_EVENTS.THEME_CHANGED, () => {
  for(const renderer of offscreenRenderers.values()) {
    const property = renderer.textColor();
    if(!property) {
      continue;
    }
    renderer.sendCompositor('configRenderer', {
      color: customProperties.getProperty(property)
    });
  }
});

// Window resize & ancestor scroll can shift emoji layout; mark dirty & schedule 1 frame.
if(typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('resize', () => {
    let anyDirty = false;
    for(const renderer of emojiRenderers) {
      renderer.offsetsDirty = true;
      anyDirty = true;
    }
    if(anyDirty) {
      scheduleEmojiRender();
    }
  }, {passive: true});
}
if(typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('scroll', (event) => {
    if(idleSuspended || !emojiRenderers.size) {
      return;
    }
    const target = event.target;
    let anyDirty = false;
    for(const renderer of emojiRenderers) {
      if(!renderer.offscreen || renderer.scrollListenElement) {
        continue;
      }
      if(!target || target === document || (target instanceof Element && target.contains(renderer))) {
        renderer.offsetsDirty = true;
        anyDirty = true;
      }
    }
    if(anyDirty) {
      scheduleEmojiRender();
    }
  }, {passive: true, capture: true});
}

export const renderEmojis = (renderers = emojiRenderers) => {
  const r = Array.from(renderers);
  const t = r.filter((r) => r.isConnected && r.checkForAnyFrame() && !r.ignoreSettingDimensions);
  if(!t.length) {
    if(renderers === emojiRenderers && emojiRenderInterval) {
      clearRenderInterval();
    }
    return false;
  }
  const legacy = [];
  const batch = [];
  let hasActiveLegacyRenderer = false;
  for(const renderer of t) {
    if(renderer.offscreen) {
      renderer.updateSuspended();
    }
    const paused = [...renderer.playersSynced.values()].reduce((acc, v) => acc + +!!v.paused, 0);
    if(renderer.playersSynced.size === paused) {
      continue; // all paused: no offsets sent, no arrivals, pixels frozen - matches today
    }
    if(!renderer.offscreen) {
      hasActiveLegacyRenderer = true;
    }
    if(renderer.offscreen && renderer.offsetsDirty === false) {
      continue; // compositor worker drives animation; steady non-scroll state needs zero layout reads
    }
    const offsets = renderer.getOffsets(); // the layout reads stay UI-side
    if(renderer.offscreen) {
      // Clear dirty unconditionally — scroll/resize/play/pause hooks re-dirty on change
      // so steady non-scrolling chatlists perform 0 forced layout reflows/sec.
      renderer.offsetsDirty = false;
      const groups = renderer.diffOffsets(offsets); // also restores placeholders for non-visible groups
      if(groups.length) {
        batch.push({rendererId: renderer.rendererId, groups});
      }
    } else if(offsets.size) {
      legacy.push([renderer, offsets]);
    } else {
      // No visible groups in this renderer — restore any cleared placeholders
      // so they fade-in fresh when scrolled back into view.
      renderer.restoreAllPlaceholders();
    }
  }
  if(batch.length) {
    compositorMessagePort.invokeCompositorVoid('setOffsets', {batch}); // change-driven: steady non-scroll state => zero messages
  }
  for(const [renderer] of legacy) {
    renderer.clearCanvas();
  }
  for(const [renderer, offsets] of legacy) {
    renderer.render(offsets);
  }
  // When every active renderer is OffscreenCanvas-backed, the DedicatedWorker owns frame
  // timing — drop the 60Hz main-thread setInterval completely until a legacy renderer appears.
  if(renderers === emojiRenderers && !hasActiveLegacyRenderer && emojiRenderInterval) {
    clearRenderInterval();
  }
  return true;
};

export const scheduleEmojiRender = () => {
  if(idleSuspended || emojiRenderInterval || emojiRenderRaf) {
    return;
  }
  if(typeof requestAnimationFrame === 'function') {
    emojiRenderRaf = requestAnimationFrame(() => {
      emojiRenderRaf = 0;
      if(!idleSuspended) {
        renderEmojis();
      }
    });
  } else {
    renderEmojis();
  }
};

function hasAnyLegacyRenderer() {
  for(const renderer of emojiRenderers) {
    if(renderer.isConnected && !renderer.offscreen) {
      return true;
    }
  }
  return false;
}

export const setRenderInterval = () => {
  if(idleSuspended) {
    return;
  }
  // Offscreen renderers only need a single coalesced offset sync, not a 60Hz timer!
  if(emojiRenderers.size > 0 && !hasAnyLegacyRenderer()) {
    scheduleEmojiRender();
    return;
  }
  if(emojiRenderInterval) {
    return;
  }
  emojiRenderInterval = window.setInterval(renderEmojis, CUSTOM_EMOJI_FRAME_INTERVAL);
  renderEmojis();
};

export const clearRenderInterval = () => {
  if(emojiRenderRaf && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(emojiRenderRaf);
    emojiRenderRaf = 0;
  }
  if(!emojiRenderInterval) {
    return;
  }
  clearInterval(emojiRenderInterval);
  emojiRenderInterval = undefined;
};

export function syncSyncedPlayerPlayback(syncedPlayer) {
  if(!syncedPlayer) {
    return;
  }
  const playing = syncedPlayer.playingElements;
  if(playing?.size) {
    for(const element of Array.from(playing)) {
      if(element.clean || element.paused || !element.isConnected) {
        playing.delete(element);
        if(!element.clean) {
          syncedPlayer.pausedElements?.add(element);
        }
      }
    }
  }
  const player = syncedPlayer.player;
  if(!player) {
    return;
  }
  const shouldPlay = !idleSuspended && !idleController.isIdle && Boolean(playing?.size);
  if(shouldPlay) {
    if(player.paused) {
      player.play();
    }
  } else if(!player.paused) {
    player.pause();
  }
}

export const setCustomEmojiIdleSuspended = (suspended) => {
  const next = Boolean(suspended);
  if(idleSuspended === next) {
    return;
  }
  idleSuspended = next;
  if(next) {
    clearRenderInterval();
    for(const renderer of offscreenRenderers.values()) {
      renderer.setSuspended?.(true);
    }
    for(const syncedPlayer of syncedPlayers.values()) {
      const player = syncedPlayer?.player;
      if(player && !player.paused) {
        player.pause();
      }
    }
    return;
  }
  for(const renderer of offscreenRenderers.values()) {
    renderer.updateSuspended?.();
  }
  for(const syncedPlayer of syncedPlayers.values()) {
    syncSyncedPlayerPlayback(syncedPlayer);
  }
  if(syncedPlayers.size > 0) {
    setRenderInterval();
  }
};
