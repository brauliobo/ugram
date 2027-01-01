// * thanks https://github.com/dkaraush/particles for webgl version

import {MOUNT_CLASS_TO} from '@config/debug';
import {animate} from '@helpers/animation';
import {animateValue, simpleEasing} from '@helpers/animateValue';
import callbackify from '@helpers/callbackify';
import deferredPromise from '@helpers/cancellablePromise';
import customProperties from '@helpers/dom/customProperties';
import getUnsafeRandomInt from '@helpers/number/getUnsafeRandomInt';
import {doubleRaf} from '@helpers/schedulers';
import withTimeout from '@helpers/schedulers/withTimeout';
import {applyColorOnContext} from '@lib/lottie/lottiePlayer';
import host, {HOST_EVENTS} from '@/host';
import animationIntersector from '@components/animationIntersector';
import BluffSpoilerController from '@components/bluffSpoilerController';
import DotRendererCore, {buildDotRendererConfig, drawClippingCircle, getDefaultParticlesCount} from '@components/dotRendererCore';
import {drawImageFromSource} from '@components/messageSpoilerOverlay/drawImageFromSource';
import {adjustSpaceBetweenCloseRects, getInnerCustomRect, toDOMRectArray} from '@components/messageSpoilerOverlay/utils';
import {observeResize} from '@components/resizeObserver';
import {retainSpoilerRenderer} from '@components/spoilerRendererConnection';
import uiEvents, {UI_EVENTS} from '@/ui/uiEvents';

const SHADER_URLS = {
  vertex: 'assets/img/spoiler_vertex.glsl',
  fragment: 'assets/img/spoiler_fragment.glsl'
};

const TEXT_SPOILER_WIDTH = 240;
const TEXT_SPOILER_HEIGHT = 120;
const IMAGE_SPOILER_SIZE = 480;
// * how long to wait for the worker's `*-inited` answer before giving up on this init round
const WORKER_INIT_TIMEOUT = 8000;
const MEDIA_DUST_SLOWDOWN = 1.9;
const MEDIA_DUST_MIN_DURATION = 1800;
const MEDIA_IMAGE_WAIT = 80;
// * how long the page's cover waits for the worker to draw its own: a worker that draws nothing does not hold it up, and
// * a slow one has its first frames (the first builds the grains) well before
const MEDIA_COVER_HANDOFF_TIMEOUT = 1000;

// * where the page draws the media under a spoiler, in its canvas's pixels: the element's box, and the picture in it as
// * its object-fit lays it out (at the middle, object-position's default) - a fitted photo stands in a box of its own,
// * a slideshow's picture is contained in its
function getMediaPlacement(source, canvasRect, dpr) {
  if(!(source instanceof HTMLElement)) return;

  const box = source.getBoundingClientRect();
  const [naturalWidth, naturalHeight] =
    source instanceof HTMLImageElement ? [source.naturalWidth, source.naturalHeight] :
    source instanceof HTMLVideoElement ? [source.videoWidth, source.videoHeight] :
    source instanceof HTMLCanvasElement ? [source.width, source.height] :
    [box.width, box.height];
  if(!naturalWidth || !naturalHeight || !box.width || !box.height) return;

  const fit = getComputedStyle(source).objectFit;
  const contain = Math.min(box.width / naturalWidth, box.height / naturalHeight);
  const scale =
    fit === 'cover' ? Math.max(box.width / naturalWidth, box.height / naturalHeight) :
    fit === 'contain' ? contain :
    fit === 'scale-down' ? Math.min(1, contain) :
    fit === 'none' ? 1 :
    undefined; // * fill: stretched over the box
  const width = scale === undefined ? box.width : naturalWidth * scale;
  const height = scale === undefined ? box.height : naturalHeight * scale;
  const toCanvas = (x, y, w, h) =>
    ({x: (x - canvasRect.left) * dpr, y: (y - canvasRect.top) * dpr, width: w * dpr, height: h * dpr});

  return {
    rect: toCanvas(box.left + (box.width - width) / 2, box.top + (box.height - height) / 2, width, height),
    clip: toCanvas(box.left, box.top, box.width, box.height)
  };
}

// * the worker's media dust, tinted by the picture it covers; the legacy path draws the classic dust
const getImageSpoilerConfig = (dpr) => ({
  particlesCount: 1.3 * getDefaultParticlesCount(IMAGE_SPOILER_SIZE, IMAGE_SPOILER_SIZE),
  radius: 1.5 * dpr,
  timeScale: .9,
  longevity: 1
});

// * the worker's text dust (`dust`), which gathers into the letters, is denser and finer than the classic dust the
// * legacy path draws
const getTextSpoilerConfig = (dpr, dust) => ({
  particlesCount: (dust ? 7 : 4) * getDefaultParticlesCount(TEXT_SPOILER_WIDTH, TEXT_SPOILER_HEIGHT),
  noiseSpeed: 5,
  maxVelocity: 10,
  timeScale: 1.2,
  radius: (dust ? 1.2 : 1.8) * dpr,
  forceMult: .2,
  velocityMult: .4,
  dampingMult: 2.2,
  longevity: 5.0
});

export class AnimationItemNested {
  constructor(options) {
    this.options = options;
    this.autoplay = true;
    this.loop = true;
    this.paused = true;
  }

  remove() {
    this.pause();
    this.options.onDestroy?.();
  }

  play() {
    if(!this.paused) {
      return;
    }
    this.paused = false;
    this.options.onPlay();
  }

  pause() {
    if(this.paused) {
      return;
    }
    this.paused = true;
    this.options.onPause();
  }
}

export default class DotRenderer {
  static createdIndex = -1;
  static imageSpoilerInstance;
  static textSpoilerInstance;
  static createdImageSpoilers = new WeakMap();
  static connection;
  static connectionUsers = 0; // media targets + overlay targets
  static mediaInited = false;
  static textInited = false;
  static mediaWorkerReady;
  static textWorkerReady;
  // * Spoiler 2.0, a media's reveal: what hides the page's cover once the worker has drawn the cover itself, and what
  // * ends it once nothing of the spoiler is left
  static mediaReveals = new Map();
  // * the color outlives the target it was rendered on: the element can be detached and
  // * reconnected (see BluffSpoilerController), the recolored spoiler must survive that
  static inlineSpoilerTextColors = new WeakMap();
  static inlineSpoilerUpdates = new Map();
  static onInlineAppearanceUpdate = () => DotRenderer.inlineSpoilerUpdates.forEach((update) => update());

  constructor() {
    this.drawCallbacks = new Map();
    this.targetCanvasesCount = 0;
    this.loop = true;

    const canvas = this.canvas = document.createElement('canvas');
    this.dpr = window.devicePixelRatio;
    canvas.classList.add('canvas-thumbnail', 'canvas-dots');

    this.paused = true;
    this.autoplay = true;
    this.tempId = 0;
    this.core = new DotRendererCore(canvas, SHADER_URLS);
  }

  resize(width, height, multiply, config = {}) {
    this.core.resize(width, height, this.dpr, buildDotRendererConfig(width, height, this.dpr, config));
  }

  draw() {
    if(!this.core.inited) {
      return;
    }

    this.core.draw();
    this.drawCallbacks.forEach((draw) => draw());
  }

  remove() {
    this.pause();
    this.destroy();
  }

  pause() {
    if(this.paused) {
      return;
    }

    this.paused = true;
    ++this.tempId;
  }

  play() {
    if(!this.paused) {
      return;
    }

    this.paused = false;
    const tempId = ++this.tempId;
    this.core.lastDrawTime = Date.now();

    animate(() => {
      if(this.tempId !== tempId || this.paused) {
        return false;
      }

      this.draw();
      return true;
    });
  }

  init() {
    return this.initPromise ??= callbackify(this.core.init(), () => {
      this.draw();
      return true;
    });
  }

  destroy() {
    this.core.destroy();
  }

  static create(options) {
    if(BluffSpoilerController.isWorkerSimSupported()) {
      return this.createWithWorker(options);
    }

    const {width, height, middleware, animationGroup, config} = options;
    let {imageSpoilerInstance: instance} = this;
    if(!instance) {
      instance = this.imageSpoilerInstance = new DotRenderer();
      instance.resize(IMAGE_SPOILER_SIZE, IMAGE_SPOILER_SIZE);
      window.dotRenderer = instance;
    }

    const dpr = window.devicePixelRatio;
    const {canvas, rotate, flipX, flipY} = this.createTargetCanvas(width, height, dpr, true);
    const context = canvas.getContext('2d');

    let revealAnimation;

    const x = getUnsafeRandomInt(0, Math.max(0, instance.canvas.width - canvas.width));
    const y = getUnsafeRandomInt(0, Math.max(0, instance.canvas.height - canvas.height));

    const draw = () => {
      const {width, height} = canvas;
      const isRevealed = revealAnimation?.progress >= 1;

      if(isRevealed) return;

      context.clearRect(0, 0, width, height);

      if(!revealAnimation) {
        drawImageFromSource(context, instance.canvas, x, y, width, height, 0, 0, width, height);
      } else {
        const {
          progress,
          transformedCoords,
          underLyingCtx,
          maxDist,
          maxDistUnderlyingCanvas,
          underlyingCanvasClickCoords
        } = revealAnimation;

        // Zoom (push) the particles
        const scaledProgress = progress ** 2 * 0.5;
        drawImageFromSource(
          context,
          instance.canvas,
          x + transformedCoords.x * scaledProgress,
          y + transformedCoords.y * scaledProgress,
          width * (1 - scaledProgress),
          height * (1 - scaledProgress),
          0,
          0,
          width,
          height
        );

        // Draw a clipping circle growing from where the user clicked
        drawClippingCircle(context, progress, transformedCoords, maxDist, instance.dpr);
        drawClippingCircle(underLyingCtx, progress, underlyingCanvasClickCoords, maxDistUnderlyingCanvas, instance.dpr);
      }

      if(config?.color) {
        applyColorOnContext(context, '#' + config.color.toString(16), 0, 0, width, height);
      }
    };

    ++instance.targetCanvasesCount;
    const animation = new AnimationItemNested({
      onPlay: () => {
        instance.drawCallbacks.set(canvas, draw);
        instance.play();
      },
      onPause: () => {
        instance.drawCallbacks.delete(canvas);
        if(!instance.drawCallbacks.size) {
          instance.pause();
        }
      },
      onDestroy: () => {
        if(!--instance.targetCanvasesCount) {
          instance.remove();
          this.imageSpoilerInstance = undefined;
        }
      }
    });

    animationIntersector.addAnimation({
      animation,
      group: animationGroup,
      observeElement: canvas,
      controlled: middleware,
      type: 'dots'
    });

    function revealWithAnimation(event, underLyingCanvas) {
      if(!('clientX' in event && 'clientY' in event)) return false;
      const bcr = canvas.getBoundingClientRect();

      const rectX = event.clientX - bcr.left;
      const rectY = event.clientY - bcr.top;
      let transX = rectX, transY = rectY;

      if(Number(rotate) + Number(flipX) === 1) {
        transX = bcr.width - rectX;
      }
      if(Number(rotate) + Number(flipY) === 1) {
        transY = bcr.height - rectY;
      }

      const distToMargin = Math.max(
        Math.hypot(rectX, rectY),
        Math.hypot(bcr.width - rectX, rectY),
        Math.hypot(rectX, bcr.height - rectY),
        Math.hypot(bcr.width - rectX, bcr.height - rectY)
      );
      const maxDist = distToMargin * instance.dpr + 50;

      revealAnimation = {
        underlyingCanvasClickCoords: {
          x: rectX * underLyingCanvas.width / bcr.width,
          y: rectY * underLyingCanvas.height / bcr.height
        },
        transformedCoords: {
          x: transX * instance.dpr,
          y: transY * instance.dpr
        },
        maxDist,
        maxDistUnderlyingCanvas: maxDist / canvas.width * underLyingCanvas.width,
        underLyingCtx: underLyingCanvas.getContext('2d'),
        progress: 0
      };

      const deferred = deferredPromise();

      animateValue(
        0,
        1,
        800 + (400 - distToMargin),
        (v) => {
          revealAnimation.progress = v;
          draw();
        },
        {
          onEnd: () => void deferred.resolve(),
          easing: simpleEasing
        }
      );

      return deferred;
    }

    const result = {
      canvas,
      readyResult: width && instance.init(),
      revealWithAnimation
    };

    this.createdImageSpoilers.set(canvas, result);

    return result;
  }

  static getShaderURLs() {
    const base = typeof document !== 'undefined' ? document.baseURI : window.location.href;
    return {
      vertexURL: new URL(SHADER_URLS.vertex, base).href,
      fragmentURL: new URL(SHADER_URLS.fragment, base).href
    };
  }

  static retainConnection() {
    ++this.connectionUsers;
    return this.connection ??= retainSpoilerRenderer((message) => {
      if(message.type === 'media-inited') {
        this.mediaWorkerReady?.resolve();
      } else if(message.type === 'text-inited') {
        this.textWorkerReady?.resolve();
      } else if(message.type === 'media-revealing') {
        this.mediaReveals.get(message.id)?.covered();
      } else if(message.type === 'media-revealed') {
        this.mediaReveals.get(message.id)?.revealed();
      } else if(message.type === 'dust-error') {
        console.error('[spoiler 2.0] fell back to the classic spoiler:', message.message);
      }
    });
  }

  static releaseConnection() {
    if(--this.connectionUsers || !this.connection) return;

    this.connection.release();
    this.connection = undefined;
    this.mediaReveals.clear();
    this.mediaInited = this.textInited = false;
    this.mediaWorkerReady = this.textWorkerReady = undefined;
  }

  static watchWorkerInit(deferred, unlatch) {
    const timeout = window.setTimeout(() => {
      unlatch();
      deferred.resolve();
    }, WORKER_INIT_TIMEOUT);

    deferred.then(() => clearTimeout(timeout), () => clearTimeout(timeout));
  }

  static initMediaSim() {
    if(this.mediaInited) return;
    this.mediaInited = true;

    const deferred = this.mediaWorkerReady = deferredPromise();
    this.watchWorkerInit(deferred, () => {
      if(this.mediaWorkerReady === deferred) {
        this.mediaInited = false;
      }
    });

    const dpr = window.devicePixelRatio;
    this.connection.postMessage({
      type: 'media-init',
      width: IMAGE_SPOILER_SIZE,
      height: IMAGE_SPOILER_SIZE,
      dpr,
      config: buildDotRendererConfig(IMAGE_SPOILER_SIZE, IMAGE_SPOILER_SIZE, dpr, getImageSpoilerConfig(dpr)),
      ...this.getShaderURLs()
    });
  }

  static initTextSim() {
    if(this.textInited) return;
    this.textInited = true;

    const deferred = this.textWorkerReady = deferredPromise();
    this.watchWorkerInit(deferred, () => {
      if(this.textWorkerReady === deferred) {
        this.textInited = false;
      }
    });

    const dpr = Math.min(2, window.devicePixelRatio);
    this.connection.postMessage({
      type: 'text-init',
      width: TEXT_SPOILER_WIDTH,
      height: TEXT_SPOILER_HEIGHT,
      dpr,
      config: buildDotRendererConfig(TEXT_SPOILER_WIDTH, TEXT_SPOILER_HEIGHT, dpr, getTextSpoilerConfig(dpr, true)),
      ...this.getShaderURLs()
    });
  }

  static createTargetCanvas(width, height, dpr, disguise) {
    const index = ++this.createdIndex;

    const canvas = document.createElement('canvas');
    canvas.classList.add('canvas-thumbnail', 'canvas-dots');
    if(width) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }

    const rotate = disguise && (index % 4) === 1;
    const flipX = disguise && (index % 4) === 2;
    const flipY = disguise && (index % 4) === 3;

    const transforms = [
      rotate && 'rotate(180deg)',
      flipX && 'scaleX(-1)',
      flipY && 'scaleY(-1)'
    ].filter(Boolean);
    if(transforms.length) {
      canvas.style.transform = transforms.join(' ');
    }

    return {canvas, rotate, flipX, flipY};
  }

  static createWithWorker({width, height, middleware, animationGroup, config, thumbnail}) {
    const connection = this.retainConnection();
    this.initMediaSim();
    const dpr = window.devicePixelRatio;
    const {canvas} = this.createTargetCanvas(width, height, dpr, false);
    const id = this.createdIndex;

    const simSize = IMAGE_SPOILER_SIZE * dpr;
    const x = getUnsafeRandomInt(0, Math.max(0, simSize - canvas.width));
    const y = getUnsafeRandomInt(0, Math.max(0, simSize - canvas.height));

    const offscreen = canvas.transferControlToOffscreen();
    connection.postMessage({
      type: 'media-attach',
      id,
      canvas: offscreen,
      x,
      y,
      color: config?.color ? '#' + config.color.toString(16) : undefined
    }, [offscreen]);

    let detached = false;
    const postBitmap = (message) => {
      if(!detached && this.connection) this.connection.postMessage({...message, id}, [message.bitmap]);
      else message.bitmap.close();
    };

    if(thumbnail && typeof(createImageBitmap) === 'function') {
      createImageBitmap(thumbnail).then((bitmap) => postBitmap({type: 'media-thumbnail', bitmap}), () => {});
    }

    const animation = new AnimationItemNested({
      onPlay: () => this.connection?.postMessage({type: 'media-play', id}),
      onPause: () => this.connection?.postMessage({type: 'media-pause', id}),
      onDestroy: () => {
        detached = true;
        this.mediaReveals.delete(id);
        this.connection?.postMessage({type: 'media-detach', id});
        this.releaseConnection();
      }
    });

    animationIntersector.addAnimation({
      animation,
      group: animationGroup,
      observeElement: canvas,
      controlled: middleware,
      type: 'dots'
    });

    const revealWithAnimation = (event, underLyingCanvas, mediaSource) => {
      if(!('clientX' in event && 'clientY' in event)) return false;
      const bcr = canvas.getBoundingClientRect();

      const rectX = event.clientX - bcr.left;
      const rectY = event.clientY - bcr.top;

      const distToMargin = Math.max(
        Math.hypot(rectX, rectY),
        Math.hypot(bcr.width - rectX, rectY),
        Math.hypot(rectX, bcr.height - rectY),
        Math.hypot(bcr.width - rectX, bcr.height - rectY)
      );
      const maxDist = distToMargin * dpr + 50;
      const dustDuration = Math.max(MEDIA_DUST_MIN_DURATION, (800 + (400 - distToMargin)) * MEDIA_DUST_SLOWDOWN);
      const deferred = deferredPromise();
      const imagePromise = mediaSource && typeof(createImageBitmap) === 'function' ?
        createImageBitmap(mediaSource).catch(() => undefined) :
        Promise.resolve(undefined);
      const placement = mediaSource && getMediaPlacement(mediaSource, bcr, dpr);
      withTimeout(imagePromise, MEDIA_IMAGE_WAIT).then((bitmap) => {
        if(!bitmap) imagePromise.then((late) => late?.close());
        if(detached) {
          bitmap?.close();
          return;
        }

        if(bitmap) postBitmap({type: 'media-image', bitmap, placement});

        const hideCover = () => underLyingCanvas.style.visibility = 'hidden';
        const revealed = () => {
          this.mediaReveals.delete(id);
          deferred.resolve();
        };
        this.mediaReveals.set(id, {covered: () => doubleRaf().then(hideCover), revealed});
        setTimeout(hideCover, MEDIA_COVER_HANDOFF_TIMEOUT);
        this.connection?.postMessage({
          type: 'media-reveal',
          id,
          coords: {x: rectX * dpr, y: rectY * dpr},
          maxDist,
          duration: dustDuration
        });
        setTimeout(revealed, dustDuration);
      });

      return deferred;
    };

    const result = {
      canvas,
      readyResult: width && this.mediaWorkerReady,
      revealWithAnimation
    };

    this.createdImageSpoilers.set(canvas, result);

    return result;
  }

  static getImageSpoilerByElement(element) {
    return this.createdImageSpoilers.get(element);
  }

  static getTextSpoilerInstance() {
    if(this.textSpoilerInstance) return this.textSpoilerInstance;

    const instance = this.textSpoilerInstance = new DotRenderer();
    instance.dpr = Math.min(2, window.devicePixelRatio);
    instance.resize(TEXT_SPOILER_WIDTH, TEXT_SPOILER_HEIGHT, undefined, getTextSpoilerConfig(instance.dpr, false));

    MOUNT_CLASS_TO.textSpoilerRenderer = instance;

    return instance;
  }

  static attachTextSpoilerTarget({middleware, animationGroup, canvas, draw, observeElement = canvas, onDestroy}) {
    const instance = this.getTextSpoilerInstance();

    ++instance.targetCanvasesCount;

    const animation = new AnimationItemNested({
      onPlay: () => {
        instance.drawCallbacks.set(canvas, draw);
        instance.play();
      },
      onPause: () => {
        instance.drawCallbacks.delete(canvas);
        if(!instance.drawCallbacks.size) {
          instance.pause();
        }
      },
      onDestroy: () => {
        if(!--instance.targetCanvasesCount) {
          instance.remove();
          this.textSpoilerInstance = undefined;
        }
        onDestroy?.();
      }
    });

    animationIntersector.addAnimation({
      animation,
      group: animationGroup,
      observeElement,
      controlled: middleware,
      type: 'dots'
    });

    return {
      animation,
      sourceCanvas: instance.canvas,
      dpr: instance.dpr,
      readyResult: instance.init()
    };
  }

  static attachTextSpoilerOverlay({canvas, middleware, animationGroup, observeElement = canvas, onDestroy}) {
    const connection = this.retainConnection();
    this.initTextSim();

    const id = ++this.createdIndex;
    const dpr = Math.min(2, window.devicePixelRatio);
    const offscreen = canvas.transferControlToOffscreen();
    connection.postMessage({type: 'overlay-attach', id, canvas: offscreen, dpr}, [offscreen]);

    const animation = new AnimationItemNested({
      onPlay: () => this.connection?.postMessage({type: 'overlay-play', id}),
      onPause: () => this.connection?.postMessage({type: 'overlay-pause', id}),
      onDestroy: () => {
        this.connection?.postMessage({type: 'overlay-detach', id});
        this.releaseConnection();
        onDestroy?.();
      }
    });

    animationIntersector.addAnimation({
      animation,
      group: animationGroup,
      observeElement,
      controlled: middleware,
      type: 'dots'
    });

    return {
      animation,
      dpr,
      readyResult: this.textWorkerReady,
      overlay: {
        update: (payload) => this.connection?.postMessage({type: 'overlay-update', id, ...payload}),
        unwrap: (coords, maxDist, duration) => this.connection?.postMessage({type: 'overlay-unwrap', id, coords, maxDist, duration}),
        wrap: (duration) => this.connection?.postMessage({type: 'overlay-wrap', id, duration}),
        reset: () => this.connection?.postMessage({type: 'overlay-reset', id}),
        clear: () => this.connection?.postMessage({type: 'overlay-clear', id}),
        glyphs: (bitmap) => this.connection?.postMessage({type: 'overlay-glyphs', id, bitmap}, [bitmap])
      }
    };
  }

  static attachBluffTextSpoilerTarget(element, textColor) {
    BluffSpoilerController.observeReconnection(element, (el) => this.attachBluffTextSpoilerTarget(el));
    if(textColor !== undefined) {
      this.inlineSpoilerTextColors.set(element, textColor);
    }

    const canvas = element.querySelector('.bluff-spoiler-canvas');
    if(!canvas) return;

    if(BluffSpoilerController.isWorkerSimSupported()) {
      this.attachBluffTextSpoilerTargetWithWorker(element, canvas);
    } else {
      this.attachBluffTextSpoilerTargetOnMain(element, canvas);
    }
  }

  static watchInlineSpoiler(element, canvas, update) {
    const wasEmpty = !this.inlineSpoilerUpdates.size;
    this.inlineSpoilerUpdates.set(element, update);
    const targetElement = typeof(canvas) === 'function' ? element : canvas;
    const callback = typeof(canvas) === 'function' ? canvas : update;
    const unobserve = observeResize(targetElement, () => callback());
    if(wasEmpty) {
      this.unsubscribeThemeChanged = host.events.on(HOST_EVENTS.THEME_CHANGED, this.onInlineAppearanceUpdate);
      uiEvents.addEventListener(UI_EVENTS.CHAT_BACKGROUND_SET, this.onInlineAppearanceUpdate);
    }

    return () => {
      unobserve();
      this.inlineSpoilerUpdates.delete(element);
      if(!this.inlineSpoilerUpdates.size) {
        this.unsubscribeThemeChanged();
        uiEvents.removeEventListener(UI_EVENTS.CHAT_BACKGROUND_SET, this.onInlineAppearanceUpdate);
      }
    };
  }

  static setInlineSpoilersTextColor(container, textColor) {
    this.inlineSpoilerUpdates.forEach((update, element) => {
      if(this.inlineSpoilerTextColors.get(element) === textColor || !container.contains(element)) {
        return;
      }

      this.inlineSpoilerTextColors.set(element, textColor);
      update(true);
    });
  }

  static getInlineSpoilerParticleColor(element) {
    const rawProperty = this.inlineSpoilerTextColors.get(element);
    const property = typeof rawProperty === 'function' ? rawProperty() : rawProperty;
    const paletteColor = property && document.documentElement.style.getPropertyValue('--' + property);
    if(paletteColor?.startsWith('#')) return paletteColor;
    return property ? customProperties.getPropertyAsColor(property) : getComputedStyle(element).color;
  }

  static getBluffTextSpoilerState(element, canvas, dpr, previousState, onlyColor) {
    if(onlyColor) {
      return previousState && {...previousState, particleColor: this.getInlineSpoilerParticleColor(element)};
    }

    const bounds = element.getBoundingClientRect();
    if(!bounds.width || !bounds.height) return;

    canvas.style.width = bounds.width + 'px';
    canvas.style.height = bounds.height + 'px';

    const canvasBounds = canvas.getBoundingClientRect();
    const currentLeft = parseFloat(canvas.style.left) || 0;
    const currentTop = parseFloat(canvas.style.top) || 0;
    canvas.style.left = currentLeft + bounds.left - canvasBounds.left + 'px';
    canvas.style.top = currentTop + bounds.top - canvasBounds.top + 'px';

    const rects = adjustSpaceBetweenCloseRects(
      toDOMRectArray(element.getClientRects()).map((rect) => getInnerCustomRect(bounds, rect))
    );

    return {
      width: Math.round(bounds.width * dpr),
      height: Math.round(bounds.height * dpr),
      rects,
      backgroundColor: 'transparent',
      particleColor: this.getInlineSpoilerParticleColor(element)
    };
  }

  static attachBluffTextSpoilerTargetWithWorker(element, canvas) {
    let destroyed = false;
    let unwatch;
    let state;
    const target = this.attachTextSpoilerOverlay({
      canvas,
      animationGroup: 'BLUFF-SPOILER',
      observeElement: element,
      onDestroy: () => {
        destroyed = true;
        unwatch?.();
        element.classList.remove('is-visible');
        canvas.replaceWith(canvas.cloneNode(false));
      }
    });

    const update = (onlyColor) => {
      state = this.getBluffTextSpoilerState(element, canvas, target.dpr, state, onlyColor);
      if(state) target.overlay.update(state);
    };
    unwatch = this.watchInlineSpoiler(element, canvas, update);

    callbackify(target.readyResult, () => {
      if(destroyed) return;
      update();
      requestAnimationFrame(() => !destroyed && element.classList.add('is-visible'));
    });

    requestAnimationFrame(() => !destroyed && update());
  }

  static attachBluffTextSpoilerTargetOnMain(element, canvas) {
    const context = canvas.getContext('2d');
    let state;
    let destroyed = false;
    let unwatch;

    const draw = () => {
      const {sourceCanvas, dpr} = target;
      if(!state || !sourceCanvas) return;

      context.clearRect(0, 0, canvas.width, canvas.height);

      for(const rect of state.rects) {
        const x = rect.left * dpr;
        const y = rect.top * dpr;
        const width = rect.width * dpr;
        const height = rect.height * dpr;

        drawImageFromSource(context, sourceCanvas, x, y, width, height, x, y, width, height);
        applyColorOnContext(context, state.particleColor, x, y, width, height);
      }

      element.classList.add('is-visible');
    };

    const update = (onlyColor) => {
      const newState = this.getBluffTextSpoilerState(element, canvas, target.dpr, state, onlyColor);
      if(!newState) return;

      state = newState;
      if(canvas.width !== state.width || canvas.height !== state.height) {
        canvas.width = state.width;
        canvas.height = state.height;
      }
      draw();
    };

    const target = this.attachTextSpoilerTarget({
      canvas,
      draw,
      animationGroup: 'BLUFF-SPOILER',
      observeElement: element,
      onDestroy: () => {
        destroyed = true;
        unwatch?.();
        element.classList.remove('is-visible');
      }
    });
    unwatch = this.watchInlineSpoiler(element, canvas, update);

    callbackify(target.readyResult, () => !destroyed && update());

    requestAnimationFrame(() => !destroyed && update());
  }
}

MOUNT_CLASS_TO['DotRenderer'] = DotRenderer;
