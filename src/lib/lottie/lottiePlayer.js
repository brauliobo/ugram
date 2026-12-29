import IS_APPLE_MX from '@environment/appleMx';
import {IS_ANDROID, IS_APPLE_MOBILE, IS_APPLE, IS_SAFARI} from '@environment/userAgent';
import EventListenerBase from '@helpers/eventListenerBase';
import {doubleRaf} from '@helpers/schedulers';
import lottieMessagePort from '@lib/lottie/lottieMessagePort';
import SHOULD_RENDER_OFFSCREEN from '@lib/lottie/shouldRenderOffscreen';
import IS_IMAGE_BITMAP_SUPPORTED from '@environment/imageBitmapSupport';
import framesCache, {FramesCache} from '@helpers/framesCache';
import customProperties from '@helpers/dom/customProperties';
import resolveValue from '@helpers/resolveValue';
import applyColorOnContext, {lottieColorToString} from '@helpers/canvas/applyColorOnContext';
import {ensureCompositor, ensureDecodeChannel} from '@lib/customEmoji/compositorChannels';
import compositorMessagePort from '@lib/customEmoji/compositorMessagePort';
import IS_SHARED_WORKER_OFFSCREEN_CANVAS_SUPPORTED from '@environment/sharedWorkerOffscreenCanvasSupport';
import {
  PRESENT_PAINT_WAITS,
  computeWallClockFrameAdvance,
  getLottiePixelRatio,
  isLottieTeardownError
} from '@lib/lottie/player/helpers';
import {freeRunMethods} from '@lib/lottie/player/freeRun';
import {renderingMethods} from '@lib/lottie/player/rendering';

export {
  applyColorOnContext,
  isLottieTeardownError,
  computeWallClockFrameAdvance,
  getLottiePixelRatio
};

class LottiePlayer extends EventListenerBase {
  constructor({el, options}) {
    super(true);
    this.offscreen = false;
    this.width = 0;
    this.height = 0;
    this.destroyed = false;
    this.paused = true;
    this.direction = 1;
    this.speed = 1;
    this.autoplay = true;
    this.loop = true;
    this.group = '';
    this.cachingDelta = 0;
    this.playedTimes = 0;
    this.failed = false;
    this.reqId = lottieMessagePort.getNextTaskId();
    this.workerId = lottieMessagePort.getNextWorkerIndex();
    this.el = el;
    for(const i in options) {
      if(this.hasOwnProperty(i)) {
        this[i] = options[i];
      }
    }
    this._loop = this.loop;
    this._autoplay = this.autoplay;
    this.initFrame = options.initFrame;
    this.color = options.color;
    this.textColor = options.textColor;
    this.name = options.name;
    this.skipFirstFrameRendering = options.skipFirstFrameRendering;
    this.toneIndex = options.toneIndex;
    this.raw = false;
    this.liteModeKey = options.liteModeKey;
    if(this.name) {
      this.cacheName = LottiePlayer.CACHE.generateName(this.name, this.width, this.height, this.color, this.toneIndex);
    }
    const eligible = SHOULD_RENDER_OFFSCREEN &&
      !options.noOffscreen &&
      !options.canvas && // LottieIcon shares ONE caller canvas across players
      !this.raw;
    this.offscreen = !eligible ? false : (options.sync ? (options.compositorDelivery ? 'emoji' : false) : 'canvas');
    // OffscreenCanvas present is incompatible with a SharedWorker (see
    // IS_SHARED_WORKER_OFFSCREEN_CANVAS_SUPPORTED), so route 'canvas' stickers through the per-tab
    // compositor worker; the shared lottie worker keeps decoding and just ships ImageBitmaps.
    this.offscreenViaCompositor = this.offscreen === 'canvas' && !IS_SHARED_WORKER_OFFSCREEN_CANVAS_SUPPORTED;
    if(this.offscreen && this.cacheName) {
      this.workerId = lottieMessagePort.getWorkerIndexForName(this.cacheName); // cache-affine routing, cross-tab sharing for free
    }
    // * Skip ratio (30fps)
    let skipRatio;
    if(options.skipRatio !== undefined) {
      skipRatio = options.skipRatio;
    } else if((IS_ANDROID || IS_APPLE_MOBILE || (IS_APPLE && !IS_SAFARI && !IS_APPLE_MX)) &&
      this.width < 100 &&
      this.height < 100 &&
      !options.needUpscale) {
      skipRatio = 0.5;
    }
    this.skipDelta = skipRatio !== undefined ? 1 / skipRatio | 0 : 1;
    // * Pixel ratio
    const pixelRatio = this.pixelRatio = getLottiePixelRatio(this.width, this.height, options.needUpscale);
    this.width = Math.round(this.width * pixelRatio);
    this.height = Math.round(this.height * pixelRatio);
    // * Cache frames params
    if(!options.noCache) {
      if(IS_APPLE && this.width > 100 && this.height > 100) {
        this.cachingDelta = 2; // 50%
      } else if(this.width < 100 && this.height < 100) {
        this.cachingDelta = Infinity; // 100%
      } else {
        this.cachingDelta = 4; // 75%
      }
    }
    if(this.offscreen === 'emoji') {
      this.canvas = []; // pixels live on the compositor's renderer canvas, never on own canvases
    } else if(!this.canvas) {
      this.canvas = this.createCanvases(pixelRatio);
      if(this.offscreen) {
        this.offscreenCanvases = this.canvas.map((canvas) => {
          canvas.dataset.offscreen = '1';
          return canvas.transferControlToOffscreen();
        });
      }
    }
    if(this.offscreen) {
      this.contexts = [];
      this.cache = FramesCache.createCache(); // offscreen players never touch the UI framesCache
    } else {
      this.initLegacySurfaces();
    }
  }

  createCanvases(pixelRatio) {
    return this.el.map(() => {
      const canvas = document.createElement('canvas');
      canvas.classList.add('lottie');
      canvas.width = this.width;
      canvas.height = this.height;
      canvas.dpr = pixelRatio;
      return canvas;
    });
  }

  // legacy surface state: contexts + raw-path buffers + UI-cache binding;
  // shared by the constructor and the offscreen-load retry belt so they cannot drift
  initLegacySurfaces() {
    this.contexts = this.canvas.map((canvas) => canvas.getContext('2d'));
    if(!IS_IMAGE_BITMAP_SUPPORTED || this.raw) {
      this.imageData = new ImageData(this.width, this.height);
      this.clamped = new Uint8ClampedArray(this.width * this.height * 4);
    }
    if(this.name) {
      this.cache = LottiePlayer.CACHE.getCache(this.cacheName);
    } else {
      this.cache ??= FramesCache.createCache();
    }
  }

  setSize(width, height) {
    this.width = width;
    this.height = height;
    if(this.offscreen) { // writing a transferred placeholder's .width throws
      if(this.offscreenViaCompositor) {
        compositorMessagePort.invokeCompositorVoid('resizeSticker', {reqId: this.reqId, width, height});
      } else {
        this.sendQueryVoid('resizeCanvases', {width, height});
      }
      return;
    }
    this.canvas.forEach((canvas) => {
      canvas.width = width;
      canvas.height = height;
    });
  }

  clearCache() {
    if(this.offscreen) {
      this.sendQueryVoid('clearFramesCache');
      return;
    }
    if(this.cachingDelta === Infinity) {
      return;
    }
    if(this.cacheName && this.cache.counter > 1) { // skip clearing because same sticker can be still visible
      return;
    }
    this.cache.clearCache();
  }

  clearCacheWhenSafe() {
    if(this.offscreen) { // the worker protects the staged bitmap - no rafId deferral needed
      this.clearCache();
      return;
    }
    if(this.rafId) { // * fix early cache clearing
      this.clearCacheOnRafId = this.rafId;
    } else {
      this.clearCache();
    }
  }

  sendQuery(method, payload, transfer) {
    return lottieMessagePort.invokeLottie(this.workerId, method, Object.assign({}, payload, {reqId: this.reqId}), transfer);
  }

  fail(error) {
    if(this.destroyed || this.failed) {
      return;
    }
    this.failed = true;
    this.error = error;
    this.dispatchEvent('error', error);
  }

  get hasFailed() {
    return this.failed;
  }

  sendQueryVoid(method, payload, transfer) {
    lottieMessagePort.invokeLottieVoid(this.workerId, method, Object.assign({}, payload, {reqId: this.reqId}), transfer);
  }

  exportFrame(frameNo) {
    return this.sendQuery('exportFrame', {frameNo});
  }

  nudgePresent() {
    if(this.offscreen === 'canvas' && this.renderedFirstFrame) {
      if(this.offscreenViaCompositor) {
        compositorMessagePort.invokeCompositorVoid('presentSticker', {reqId: this.reqId});
      } else {
        this.sendQueryVoid('presentFrame', {frameNo: this.curFrame});
      }
    }
  }

  // Resolve once the current frame is on the placeholder canvas, so a caller can drop the underlay
  // (instantly, no fade) without flashing a blank cell.
  async ensurePresented() {
    if(this.offscreen !== 'canvas' || !this.renderedFirstFrame || this.destroyed) {
      return;
    }
    if(this.offscreenViaCompositor) { // await the compositor's blit so the underlay isn't dropped over an unpainted canvas
      await compositorMessagePort.invokeCompositor('presentSticker', {reqId: this.reqId}).catch(() => {});
    } else {
      await this.sendQuery('presentFrame', {frameNo: this._curFrame}).catch(() => {});
    }
    for(let i = 0; i < PRESENT_PAINT_WAITS && !this.destroyed; ++i) {
      await doubleRaf();
    }
  }

  get hasRenderedFirstFrame() {
    return this.renderedFirstFrame;
  }

  // Unlike the event, fires even when the first frame was already rendered
  // (for example, for a player that was prepared in advance).
  onFirstFrame(callback) {
    if(this.renderedFirstFrame) {
      callback();
    } else {
      this.addEventListener('firstFrame', callback, {once: true});
    }
  }

  getResolvedColor() {
    if(this.color) {
      return lottieColorToString(this.color);
    }
    if(this.textColor) {
      return customProperties.getPropertyAsColor(resolveValue(this.textColor));
    }
  }

  sendColorToWorker(reTint) {
    if(this.offscreenViaCompositor) { // the worker holds no canvas; the compositor does the tint
      compositorMessagePort.invokeCompositorVoid('configSticker', {reqId: this.reqId, color: this.getResolvedColor()});
      return;
    }
    this.sendQueryVoid('setColor', {color: this.getResolvedColor(), reTint});
  }

  loadFromData(data, wasmUrl) {
    if(this.offscreenViaCompositor) {
      ensureCompositor();
      ensureDecodeChannel(this.workerId);
      compositorMessagePort.invokeCompositorVoid('attachSticker', {
        reqId: this.reqId,
        canvases: this.offscreenCanvases || [],
        color: this.getResolvedColor()
      }, this.offscreenCanvases?.slice());
    } else if(this.offscreen === 'emoji') {
      ensureDecodeChannel(this.workerId);
    }
    const compositorDelivery = this.offscreen === 'emoji' || this.offscreenViaCompositor;
    const offscreen = this.offscreen ? {
      canvases: compositorDelivery ? [] : (this.offscreenCanvases || []),
      cacheName: this.cacheName,
      cachingDelta: this.cachingDelta,
      color: compositorDelivery ? undefined : this.getResolvedColor(),
      compositorDelivery: compositorDelivery || undefined
    } : undefined;
    const transfer = offscreen?.canvases.length ? offscreen.canvases.slice() : undefined;
    this.offscreenCanvases = undefined;
    return this.sendQuery('loadFromData', {
      blob: data,
      wasmUrl,
      width: this.width,
      height: this.height,
      toneIndex: this.toneIndex,
      raw: this.raw,
      offscreen
    }, transfer).then(({frameCount, fps}) => {
      if(this.destroyed) {
        return;
      }
      return this.onLoad(frameCount, fps);
    }).catch((err) => {
      if(this.offscreen && !this.offscreenLoadFailed && !this.destroyed) {
        // belt: retry once in legacy mode with fresh canvases (safe - nothing is DOM-appended before firstFrame)
        console.error('offscreen loadFromData error, retrying legacy:', err, this);
        this.offscreenLoadFailed = true;
        this.sendQuery('destroy');
        if(this.offscreenViaCompositor) {
          compositorMessagePort.invokeCompositorVoid('detachSticker', {reqId: this.reqId});
          this.offscreenViaCompositor = false;
        }
        const previousReqId = this.reqId;
        this.reqId = lottieMessagePort.getNextTaskId();
        this.dispatchEvent('reqIdChanged', {previousReqId, reqId: this.reqId}); // keep lottieLoader.players re-keyed to the new id
        this.offscreen = false;
        this.canvas = this.createCanvases(this.pixelRatio);
        this.initLegacySurfaces();
        return this.loadFromData(data, wasmUrl);
      }
      if(!isLottieTeardownError(err)) {
        console.error(err, data, this);
      }
      throw err;
    });
  }

  get curFrame() {
    return this.freeRunning ? this.estimateFreeRunFrame() : this._curFrame;
  }

  set curFrame(frame) {
    this.downgradeFreeRun(); // an external frame write needs the UI clock back
    this._curFrame = frame;
  }

  addEventListener(name, callback, options) {
    super.addEventListener(name, callback, options);
    // live trigger: an external enterFrame consumer needs the UI clock back
    if(name === 'enterFrame' && this.freeRunning && callback !== this.frameListener) {
      this.downgradeFreeRun();
    }
  }

  play() {
    if(!this.paused) {
      return;
    }
    delete this.listenerResults.complete;
    this.pendingComplete = false;
    this.paused = false;
    this.setMainLoop();
  }

  pause(clearPendingRAF = true) {
    if(this.paused) {
      return;
    }
    this.paused = true;
    this.downgradeFreeRun(); // no-op unless free-running; freezes the estimate + exact reconcile on ack
    if(clearPendingRAF) {
      this.pendingComplete = false;
      clearTimeout(this.rafId);
      this.rafId = undefined;
    }
  }

  resetCurrentFrame() {
    return this.curFrame = this.initFrame ?? (this.direction === 1 ? this.minFrame : this.maxFrame);
  }

  stop(renderFirstFrame = true) {
    delete this.listenerResults.complete;
    this.pendingComplete = false;
    this.pause();
    const curFrame = this.resetCurrentFrame();
    if(renderFirstFrame) {
      this.requestFrame(curFrame);
    }
  }

  restart() {
    this.stop(false);
    this.play();
  }

  playOrRestart() {
    if(!this.paused) {
      return;
    }
    if(this.curFrame === this.maxFrame) {
      this.restart();
    } else {
      this.play();
    }
  }

  setSpeed(speed) {
    if(this.speed === speed) {
      return;
    }
    this.speed = speed;
    if(this.freeRunning) {
      this.updateFreeRunParams();
      return;
    }
    if(!this.paused) {
      this.setMainLoop();
    }
  }

  setDirection(direction) {
    if(this.direction === direction) {
      return;
    }
    this.direction = direction;
    if(this.freeRunning) {
      this.updateFreeRunParams();
      return;
    }
    if(!this.paused) {
      this.setMainLoop();
    }
  }

  remove() {
    if(this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.pause();
    this.sendQuery('destroy');
    if(this.offscreenViaCompositor) {
      compositorMessagePort.invokeCompositorVoid('detachSticker', {reqId: this.reqId});
    }
    if(this.cacheName && !this.offscreen) {
      LottiePlayer.CACHE.releaseCache(this.cacheName);
    }
    this.dispatchEvent('destroy');
    this.cleanup();
  }

  applyColor(context) {
    applyColorOnContext(context, this.color || customProperties.getPropertyAsColor(resolveValue(this.textColor)), 0, 0, this.width, this.height);
  }

  applyColorForAllContexts() {
    if(!this.color && !this.textColor) {
      return;
    }
    if(this.offscreen) {
      this.sendColorToWorker(true);
      return;
    }
    this.contexts.forEach((context) => {
      this.applyColor(context);
    });
  }

  setColor(color, renderIfPaused) {
    if(typeof (color) === 'string') {
      this.textColor = color;
    } else {
      this.color = color;
    }
    if(this.offscreen) { // a playing player picks the new color up at the next present; a paused one re-tints
      this.sendColorToWorker(renderIfPaused && this.paused);
      return;
    }
    if(renderIfPaused && this.paused) {
      this.applyColorForAllContexts();
    }
  }

  setMinMax(minFrame = 0, maxFrame = this.frameCount - 1) {
    this.minFrame = minFrame;
    this.maxFrame = maxFrame;
  }
}

Object.assign(LottiePlayer.prototype, freeRunMethods, renderingMethods);
LottiePlayer.CACHE = framesCache;

export default LottiePlayer;
