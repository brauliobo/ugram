import animationIntersector from '@components/animationIntersector';
import LazyLoadQueue from '@components/lazyLoadQueue';
import customProperties from '@helpers/dom/customProperties';
import compositorMessagePort from '@lib/customEmoji/compositorMessagePort';
import rootScope from '@lib/rootScope';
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
rootScope.addEventListener('theme_changed', () => {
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

// Window resize can shift emoji layout relative to scrollports; re-read offsets once.
if(typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('resize', () => {
    for(const renderer of emojiRenderers) {
      renderer.offsetsDirty = true;
    }
  }, {passive: true});
}

export const renderEmojis = (renderers = emojiRenderers) => {
  const r = Array.from(renderers);
  const t = r.filter((r) => r.isConnected && r.checkForAnyFrame() && !r.ignoreSettingDimensions);
  if(!t.length) {
    return false;
  }
  const legacy = [];
  const batch = [];
  for(const renderer of t) {
    if(renderer.offscreen) {
      renderer.updateSuspended();
    }
    const paused = [...renderer.playersSynced.values()].reduce((acc, v) => acc + +!!v.paused, 0);
    if(renderer.playersSynced.size === paused) {
      continue; // all paused: no offsets sent, no arrivals, pixels frozen - matches today
    }
    if(renderer.offscreen && renderer.offsetsDirty === false) {
      continue; // compositor worker drives animation; steady non-scroll state needs zero layout reads
    }
    const offsets = renderer.getOffsets(); // the layout reads stay UI-side
    if(renderer.offscreen) {
      if(renderer.scrollListenElement) {
        renderer.offsetsDirty = false;
      }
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
  // ! must stay `return true` whenever t.length > 0 - today's body returns true
  // unconditionally past the t-filter, even when every renderer is paused or
  // offset-less; returning `legacy.length > 0 || batch.length > 0` would make
  // forceRender() clearCanvas() an all-paused LEGACY renderer that today keeps
  // its pixels - a fallback-path behavior change.
  return true;
};

export const setRenderInterval = () => {
  if(emojiRenderInterval || idleSuspended) {
    return;
  }
  emojiRenderInterval = window.setInterval(renderEmojis, CUSTOM_EMOJI_FRAME_INTERVAL);
  renderEmojis();
};

export const clearRenderInterval = () => {
  if(!emojiRenderInterval) {
    return;
  }
  clearInterval(emojiRenderInterval);
  emojiRenderInterval = undefined;
};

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
    return;
  }
  for(const renderer of offscreenRenderers.values()) {
    renderer.updateSuspended?.();
  }
  if(syncedPlayers.size > 0) {
    setRenderInterval();
  }
};
