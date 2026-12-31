import {videosCache} from '@components/wrappers/sticker';
import customProperties from '@helpers/dom/customProperties';
import findUpClassName from '@helpers/dom/findUpClassName';
import getViewportSlice from '@helpers/dom/getViewportSlice';
import replaceContent from '@helpers/dom/replaceContent';
import framesCache from '@helpers/framesCache';
import mediaSizes from '@helpers/mediaSizes';
import liteMode from '@helpers/liteMode';
import {getMiddleware} from '@helpers/middleware';
import noop from '@helpers/noop';
import LottiePlayer, {applyColorOnContext, getLottiePixelRatio} from '@lib/lottie/lottiePlayer';
import SHOULD_RENDER_OFFSCREEN from '@lib/lottie/shouldRenderOffscreen';
import compositorMessagePort from '@lib/customEmoji/compositorMessagePort';
import {ensureCompositor} from '@lib/customEmoji/compositorChannels';
import CustomEmojiElement from '@lib/customEmoji/element';
import {observeResize, unobserveResize} from '@components/resizeObserver';
import {CUSTOM_EMOJI_FADE_IN_DURATION} from '@lib/customEmoji/constants';
import resolveValue from '@helpers/resolveValue';
import {
  clearRenderInterval,
  elementsFadeInStartTimes,
  emojiRenderers,
  getNextRendererId,
  globalLazyLoadQueue,
  hasRasterThumbPlaceholder,
  isAnyElementVisible,
  offscreenRenderers,
  renderEmojis,
  scheduleEmojiRender,
  syncedPlayers,
  syncedPlayersFrames
} from '@lib/customEmoji/renderer/state';
import {wrapEmojiMethods} from '@lib/customEmoji/renderer/wrapEmoji';

export {renderEmojis};

export class CustomEmojiRendererElement extends HTMLElement {
  constructor() {
    super();
    this.offsetsDirty = true;
    this.scrollListenElement = undefined;
    this.onOverflowScroll = () => {
      this.markOffsetsDirty();
    };
    this.onResizeEntry = (entry) => {
      this.markOffsetsDirty();
      this.setDimensionsFromRect(entry.contentRect);
    };
    this.onElementCleanup = (element, syncedPlayer, middleware) => {
      element.clear(); // * it is correct
      syncedPlayer.middlewares.delete(middleware);
      // * still has some elements
      if(syncedPlayer.middlewares.size) {
        return;
      }
      if(syncedPlayer.player) {
        const frame = syncedPlayersFrames.get(syncedPlayer.player);
        if(frame) {
          frame.close?.();
          syncedPlayersFrames.delete(syncedPlayer.player);
        }
        syncedPlayersFrames.delete(syncedPlayer.player);
        if(syncedPlayer.player instanceof LottiePlayer) {
          if(this.offscreen) {
            this.sendCompositor('detachGroup', {groupId: element.docId});
          }
          syncedPlayer.player.overrideRender = noop;
          syncedPlayer.player.remove();
        } else if(syncedPlayer.player instanceof HTMLVideoElement) {
          const cacheName = framesCache.generateName('' + element.docId, 0, 0, undefined, undefined);
          delete videosCache[cacheName];
        }
        syncedPlayer.player = undefined;
      }
      if(syncedPlayers.get(syncedPlayer.key) === syncedPlayer &&
        syncedPlayers.delete(syncedPlayer.key) &&
        !syncedPlayers.size) {
        clearRenderInterval();
      }
    };
    this.classList.add('custom-emoji-renderer');
    this.canvas = document.createElement('canvas');
    this.canvas.classList.add('custom-emoji-canvas');
    this.append(this.canvas);
    this.lastSentOffsets = new Map();
    this.lastSentSuspended = false;
    this.playersSynced = new Map();
    this.textColored = new Set();
    this.clearedElements = new WeakSet();
    this.customEmojis = new Map();
    this.animationGroup = 'EMOJI';
    this.isCanvasClean = false;
  }

  // Lazy: the custom-element ctor runs before create() can decide the offscreen mode -
  // acquiring a context there would foreclose transferControlToOffscreen()
  get context() {
    return this._context ??= this.canvas.getContext('2d');
  }

  sendCompositor(method, payload, transfer) {
    compositorMessagePort.invokeCompositorVoid(method, Object.assign({}, payload, {rendererId: this.rendererId}), transfer);
  }

  markOffsetsDirty() {
    this.offsetsDirty = true;
    scheduleEmojiRender();
  }

  attachScrollListener(overflowElement) {
    const target = overflowElement ?? findUpClassName(this, 'scrollable');
    if(this.scrollListenElement === target) {
      return;
    }
    this.detachScrollListener();
    if(target) {
      this.scrollListenElement = target;
      target.addEventListener('scroll', this.onOverflowScroll, {passive: true});
    }
  }

  detachScrollListener() {
    if(this.scrollListenElement) {
      this.scrollListenElement.removeEventListener('scroll', this.onOverflowScroll);
      this.scrollListenElement = undefined;
    }
  }

  connectedCallback() {
    if(this.destroyed) {
      return;
    }
    this.offsetsDirty = true;
    this.attachScrollListener();
    if(this.offscreen) {
      this.setSuspended(false);
    }
    if(!emojiRenderers.has(this)) {
      const observeElement = this.observeResizeElement ?? this.canvas;
      if(observeElement) {
        observeResize(observeElement, this.onResizeEntry);
      }
      emojiRenderers.add(this);
    }
    if(this.playersSynced.size) {
      this.forceRender?.();
    }
  }

  disconnectedCallback() {
    if(this.isConnected || this.destroyed) {
      return;
    }
    const observeElement = this.observeResizeElement ?? this.canvas;
    if(observeElement) {
      unobserveResize(observeElement, this.onResizeEntry);
    }
    this.detachScrollListener();
    emojiRenderers.delete(this);
    if(this.offscreen) {
      this.setSuspended(true);
    }
    if(this.auto) {
      this.destroy();
    } else if(this.autoDestroyOnDisconnect) {
      queueMicrotask(() => {
        if(!this.isConnected && !this.destroyed) {
          this.destroy();
        }
      });
    }
  }

  destroy() {
    // * Idempotent: the owner's middleware onDestroy and an explicit destroy() can both land here,
    // * and clean() below re-enters through that same onDestroy
    if(this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.detachScrollListener();
    const observeElement = this.observeResizeElement ?? this.canvas;
    if(observeElement) {
      unobserveResize(observeElement, this.onResizeEntry);
    }
    this.customEmojis.forEach((elements) => {
      elements.forEach((element) => {
        element.clear();
      });
    });
    if(this.offscreen) {
      this.sendCompositor('detachRenderer');
      offscreenRenderers.delete(this.rendererId);
    }
    emojiRenderers.delete(this);
    this.playersSynced.clear();
    this.middlewareHelper?.clean();
    this.customEmojis.clear();
    this.textColored.clear();
    this.lastPausedVideo = undefined;
  }

  getOffsets(offsetsMap = new Map()) {
    if(!this.playersSynced.size) {
      return offsetsMap;
    }
    const scrollable = findUpClassName(this, 'scrollable');
    const overflowElement = scrollable || this.offsetParent;
    if(!overflowElement) {
      return offsetsMap;
    }
    if(scrollable) {
      this.attachScrollListener(scrollable);
    }
    const overflowRect = overflowElement.getBoundingClientRect();
    const rect = this.getBoundingClientRect();
    for(const elements of this.playersSynced.keys()) {
      const elementsArr = Array.from(elements);
      const placeholders = this.isSelectable ? elementsArr.map((element) => element.placeholder) : elementsArr;
      const {visible} = getViewportSlice({
        overflowElement,
        overflowRect,
        elements: placeholders.filter((el) => !(el instanceof CustomEmojiElement) || !el.syncedPlayer?.pausedElements?.has(el)),
        extraSize: this.size.height * 2.5 // let's add some margin
      });
      const offsets = visible.map(({rect: elementRect}) => {
        const top = elementRect.top - rect.top;
        const left = elementRect.left - rect.left;
        return {top, left, width: elementRect.width};
      });
      if(offsets.length) {
        offsetsMap.set(elements, offsets);
      }
    }
    return offsetsMap;
  }

  // Change-driven offsets for the compositor: flatten to [top, left, width] triples (pre-dpr),
  // include only groups whose offsets changed since the last send, and emit empty offsets
  // (stop painting) for groups that left the viewport.
  diffOffsets(offsetsMap) {
    const groups = [];
    for(const [groupId, elements] of this.customEmojis) {
      const offsets = offsetsMap.get(elements);
      if(!offsets) {
        continue;
      }
      const last = this.lastSentOffsets.get(groupId);
      let changed = !last || last.length !== offsets.length * 3;
      if(!changed) {
        for(let i = 0; i < offsets.length; ++i) {
          const {top, left, width} = offsets[i];
          if(last[i * 3] !== top || last[i * 3 + 1] !== left || last[i * 3 + 2] !== width) {
            changed = true;
            break;
          }
        }
      }
      if(changed) {
        const flat = [];
        for(const {top, left, width} of offsets) {
          flat.push(top, left, width);
        }
        this.lastSentOffsets.set(groupId, flat);
        groups.push({groupId, offsets: flat});
      }
    }
    for(const groupId of this.lastSentOffsets.keys()) {
      const elements = this.customEmojis.get(groupId);
      if(elements && offsetsMap.has(elements)) {
        continue;
      }
      if(elements && isAnyElementVisible(elements)) {
        continue;
      }
      this.lastSentOffsets.delete(groupId);
      groups.push({groupId, offsets: []});
    }
    this.restoreAllPlaceholders(offsetsMap);
    return groups;
  }

  updateSuspended() {
    let suspended = false;
    for(const elements of this.playersSynced.keys()) {
      for(const element of elements) {
        if(!element.paused) {
          this.setSuspended(false);
          return;
        }
        suspended = true; // at least one (paused) element - not a vacuously-empty renderer
      }
    }
    this.setSuspended(suspended);
  }

  setSuspended(suspended) {
    if(this.lastSentSuspended !== suspended) {
      this.lastSentSuspended = suspended;
      if(!suspended) {
        this.offsetsDirty = true;
      }
      this.sendCompositor('suspendRenderer', {suspended});
    }
  }

  clearCanvas() {
    if(this.offscreen) {
      return;
    }
    if(this.isCanvasClean) {
      return;
    }
    const {context, canvas} = this;
    context.clearRect(0, 0, canvas.width, canvas.height);
    this.isCanvasClean = true;
  }

  render(offsetsMap) {
    if(this.offscreen) {
      return;
    }
    const {context, canvas, isDimensionsSet} = this;
    if(!isDimensionsSet) {
      this.setDimensionsFromRect(undefined, false);
    }
    this.isCanvasClean = false;
    const {width, height, dpr} = canvas;
    const animationsEnabled = liteMode.isAvailable('emoji_appear');
    let _color;
    for(const [elements, offsets] of offsetsMap) {
      const player = this.playersSynced.get(elements);
      const frame = syncedPlayersFrames.get(player) || (player instanceof HTMLVideoElement ? player : undefined);
      if(!frame) {
        continue;
      }
      const isImageData = frame instanceof ImageData;
      let frameWidth, frameHeight;
      if(player instanceof HTMLVideoElement) {
        frameWidth = this.size.width * dpr;
        frameHeight = this.size.height * dpr;
      } else {
        frameWidth = frame.width;
        frameHeight = frame.height;
      }
      const elementWidth = Math.round(offsets[0].width * dpr);
      if(elementWidth !== frameWidth) {
        frameWidth = elementWidth;
        frameHeight = elementWidth;
      }
      const maxLeft = width - frameWidth;
      const color = this.textColored.has(elements) ? (_color ?? (_color = customProperties.getProperty(this.textColor()))) : undefined;
      let alpha = 1;
      if(animationsEnabled) {
        let startTime = elementsFadeInStartTimes.get(elements);
        if(startTime === undefined) {
          const skipFade = hasRasterThumbPlaceholder(elements);
          startTime = skipFade ? 0 : performance.now();
          elementsFadeInStartTimes.set(elements, startTime);
        }
        alpha = Math.min(1, (performance.now() - startTime) / CUSTOM_EMOJI_FADE_IN_DURATION);
      }
      const applyFade = alpha < 1 && !isImageData;
      if(!applyFade && !this.clearedElements.has(elements) && !this.isSelectable) {
        if(this.isSelectable) {
          elements.forEach((element) => {
            element.lastChildWas ??= element.lastChild;
            replaceContent(element, element.firstChild);
          });
          this.clearedElements.add(elements);
        } else {
          this.clearPlaceholders(elements);
        }
      }
      if(applyFade) {
        context.globalAlpha = alpha;
      }
      offsets.forEach(({top, left}) => {
        top = Math.round(top * dpr);
        left = Math.round(left * dpr);
        if(left < 0 || left > maxLeft) {
          return;
        }
        if(isImageData) {
          context.putImageData(frame, left, top);
        } else {
          context.drawImage(frame, left, top, frameWidth, frameHeight);
        }
        if(color) {
          applyColorOnContext(context, color, left, top, frameWidth, frameHeight);
        }
      });
      if(applyFade) {
        context.globalAlpha = 1;
      }
    }
    for(const elements of this.customEmojis.values()) {
      if(!offsetsMap.has(elements) &&
        this.clearedElements.has(elements) &&
        !isAnyElementVisible(elements)) {
        this.restorePlaceholders(elements);
      }
    }
  }

  clearPlaceholders(elements) {
    elements.forEach((element) => {
      element.savedChildren ??= Array.from(element.childNodes);
      element.replaceChildren();
    });
    this.clearedElements.add(elements);
  }

  restorePlaceholders(elements) {
    if(this.isSelectable) {
      return;
    }
    if(this.offscreen) { // re-arm the compositor fade so the group fades again on viewport re-entry
      const docId = elements.values().next().value?.docId;
      if(docId !== undefined) {
        this.sendCompositor('resetFade', {groupId: docId});
      }
    }
    elements.forEach((element) => {
      const saved = element.savedChildren;
      if(saved?.length && !element.firstChild) {
        element.replaceChildren(...saved);
      }
    });
    this.clearedElements.delete(elements);
    elementsFadeInStartTimes.delete(elements);
  }

  restoreAllPlaceholders(except) {
    for(const elements of this.customEmojis.values()) {
      if(!except?.has(elements) && this.clearedElements.has(elements) && !isAnyElementVisible(elements)) {
        this.restorePlaceholders(elements);
      }
    }
  }

  checkForAnyFrame() {
    if(this.offscreen) { // frames never land UI-side - the player tracks its first ack
      for(const player of this.playersSynced.values()) {
        if(player instanceof LottiePlayer && player.offscreen === 'emoji' && player.hasRenderedFirstFrame) {
          return true;
        }
      }
      return false;
    }
    for(const player of this.playersSynced.values()) {
      if(syncedPlayersFrames.has(player) || player instanceof HTMLVideoElement) {
        return true;
      }
    }
    return false;
  }

  remove() {
    super.remove();
  }

  setDimensionsFromRect(rect = this.lastRect, forceRenderAfter = true) {
    const {canvas} = this;
    const {dpr} = canvas;
    if(this.lastRect !== rect) {
      this.lastRect = rect;
    }
    if(!rect || !dpr || this.ignoreSettingDimensions) {
      return;
    }
    const {width, height} = rect;
    const newWidth = Math.floor(Math.round(width * dpr));
    const newHeight = Math.floor(Math.round(height * dpr));
    if(this.offscreen) { // a transferred placeholder's .width is unreliable and writing it throws
      const {lastSentSize} = this;
      if(lastSentSize && lastSentSize.width === newWidth && lastSentSize.height === newHeight) {
        return;
      }
      this.lastSentSize = {width: newWidth, height: newHeight};
      this.sendCompositor('resizeRenderer', {width: newWidth, height: newHeight});
    } else {
      if(canvas.width === newWidth && canvas.height === newHeight) {
        return;
      }
      canvas.width = newWidth;
      canvas.height = newHeight;
    }
    this.isDimensionsSet = true;
    this.isCanvasClean = true;
    if(this.observeResizeElement || this.observeResizeElement === false) {
      this.canvas.style.setProperty('width', width + 'px', 'important');
      this.canvas.style.setProperty('height', height + 'px', 'important');
    }
    if(this.forceRenderAfterSize || (this.isSelectable && forceRenderAfter)) {
      this.forceRenderAfterSize = undefined;
      this.forceRender();
    }
  }

  forceRender() {
    if(!this.isDimensionsSet) {
      return;
    }
    this.offsetsDirty = true;
    if(!renderEmojis(new Set([this]))) {
      if(this.offscreen) {
        this.sendCompositor('clearRenderer');
      } else {
        this.clearCanvas();
      }
    }
  }

  setTextColor(textColor) {
    this._textColor = textColor;
    this.syncTextColor();
  }

  static create(options) {
    const renderer = new CustomEmojiRendererElement();
    renderer.animationGroup = options.animationGroup;
    renderer.size = options.customEmojiSize || mediaSizes.active.customEmoji;
    renderer.isSelectable = options.isSelectable;
    // isSelectable renderers stay whole-renderer legacy (live HTMLVideoElement compositing occurs only there)
    renderer.offscreen = SHOULD_RENDER_OFFSCREEN && !options.isSelectable;
    if(renderer.offscreen) {
      renderer.rendererId = getNextRendererId();
      offscreenRenderers.set(renderer.rendererId, renderer);
      const dpr = renderer.canvas.dpr = getLottiePixelRatio(renderer.size.width, renderer.size.height);
      ensureCompositor();
      renderer.canvas.dataset.offscreen = '1';
      const offscreenCanvas = renderer.canvas.transferControlToOffscreen();
      renderer.sendCompositor('attachRenderer', {
        canvas: offscreenCanvas,
        dpr,
        fadeEnabled: liteMode.isAvailable('emoji_appear')
      }, [offscreenCanvas]);
    }
    renderer._textColor = undefined;
    renderer._textColorSource = options.textColor;
    renderer.textColor = () => renderer._textColor || resolveValue(renderer._textColorSource);
    renderer.syncTextColor = () => {
      if(!renderer.offscreen) return;
      const property = renderer.textColor();
      renderer.sendCompositor('configRenderer', {
        color: property ? customProperties.getProperty(property) : undefined,
        fadeEnabled: liteMode.isAvailable('emoji_appear')
      });
    };
    renderer.observeResizeElement = options.observeResizeElement;
    renderer.renderNonSticker = options.renderNonSticker;
    if(options.wrappingDraft) {
      renderer.contentEditable = 'false';
      renderer.style.height = 'inherit';
    }
    const middleware = options.middleware;
    if(middleware) {
      renderer.middlewareHelper = middleware.create();
      renderer.middlewareHelper.get().onDestroy(() => {
        renderer.destroy?.();
      });
    } else {
      renderer.auto = true;
      renderer.middlewareHelper = getMiddleware();
    }
    renderer.syncTextColor();
    return renderer;
  }
}

Object.assign(CustomEmojiRendererElement.prototype, wrapEmojiMethods);
CustomEmojiRendererElement.globalLazyLoadQueue = globalLazyLoadQueue;

window.syncedPlayers = syncedPlayers;
window.emojiRenderers = emojiRenderers;
customElements.define('custom-emoji-renderer-element', CustomEmojiRendererElement);
