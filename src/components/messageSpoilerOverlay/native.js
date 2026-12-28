import {animateValue} from '@helpers/animateValue';
import {animate} from '@helpers/animation';
import ListenerSetter from '@helpers/listenerSetter';
import debounce from '@helpers/schedulers/debounce';
import {logger} from '@lib/logger';
import rootScope from '@lib/rootScope';
import BluffSpoilerController from '@components/bluffSpoilerController';
import DotRenderer from '@components/dotRenderer';
import {observeResize} from '@components/resizeObserver';
import {drawImageFromSource} from '@components/messageSpoilerOverlay/drawImageFromSource';
import drawGlyphMask from '@components/messageSpoilerOverlay/glyphMask';
import {
  adjustSpaceBetweenCloseRects,
  computeMaxDistToMargin,
  getCustomDOMRectsForSpoilerSpan,
  getParticleColor,
  getTimeForDist,
  isMouseCloseToAnySpoilerElement,
  UnwrapEasing
} from '@components/messageSpoilerOverlay/utils';

const UNWRAPPED_TIMEOUT_MS = 10e3;
const OVERLAY_HEIGHT_STEP = 256;
const log = logger('spoiler-overlay');
const overlayControls = new WeakMap();

export function updateNativeMessageSpoilerOverlays(root) {
  root.querySelectorAll('.message-spoiler-overlay').forEach((element) => overlayControls.get(element)?.update());
}

export function createNativeMessageSpoilerOverlay(props) {
  const element = document.createElement('div');
  const canvas = document.createElement('canvas');
  const useWorker = BluffSpoilerController.isWorkerSimSupported();
  const ctx = useWorker ? undefined : canvas.getContext('2d');
  const offScreenCanvas = useWorker ? undefined : document.createElement('canvas');
  const offScreenCtx = offScreenCanvas?.getContext('2d');
  const listenerSetter = new ListenerSetter();
  const rendererMiddleware = props.middleware.create();
  let spanRects = [];
  let backgroundColor = 'transparent';
  let particleColor = getParticleColor();
  let unwrapProgress = 0;
  let clickCoordinates;
  let maxDist;
  let rendererInitResult;
  let overlayHandle;
  let glyphsKey;
  let resizing = false;
  let unwrapTimeout;
  let cancelAnimation;
  let failTimeout;
  let showTimeout;
  let disposed = false;

  element.className = 'message-spoiler-overlay';
  canvas.className = 'message-spoiler-overlay__canvas message-spoiler-overlay__canvas--hidden' +
    (useWorker ? ' message-spoiler-overlay__canvas--committed-size' : '');
  element.append(canvas);

  const dpr = () => rendererInitResult?.dpr || window.devicePixelRatio;
  const canShowSpoilers = () => !!rendererInitResult && !!spanRects.length;
  const getOverlaySize = (rect) => ({
    width: Math.round(rect.width * dpr()),
    height: Math.round(Math.ceil(rect.height / OVERLAY_HEIGHT_STEP) * OVERLAY_HEIGHT_STEP * dpr())
  });
  const updateCanvasVisibility = () => {
    canvas.classList.toggle('message-spoiler-overlay__canvas--hidden', unwrapProgress === 1 || !canShowSpoilers());
    const container = props.parentElement.closest('.spoilers-container');
    if(canShowSpoilers() && !resizing) {
      window.clearTimeout(showTimeout);
      showTimeout = window.setTimeout(() => container?.classList.add('can-show-spoiler-text'), 400);
    } else if((!spanRects.length || resizing) && unwrapProgress === 0) {
      window.clearTimeout(showTimeout);
      container?.classList.remove('can-show-spoiler-text');
    }
  };
  const updateCanvasSize = () => {
    if(useWorker) return;
    const rect = props.parentElement.getBoundingClientRect();
    offScreenCanvas.width = canvas.width = rect.width * dpr();
    offScreenCanvas.height = canvas.height = rect.height * dpr();
  };
  const updateSpanRects = () => {
    const parentRect = props.parentElement.getBoundingClientRect();
    const spoilers = Array.from(props.messageElement.querySelectorAll('.spoiler-text'));
    spanRects = adjustSpaceBetweenCloseRects(
      spoilers.flatMap((spoiler) => getCustomDOMRectsForSpoilerSpan(spoiler, parentRect))
    );
  };
  const updateColors = () => {
    const targetElement = props.messageElement.parentElement;
    backgroundColor = targetElement ? window.getComputedStyle(targetElement).backgroundColor : 'transparent';
    particleColor = getParticleColor();
  };
  const pushOverlayState = () => {
    if(!overlayHandle) return;
    const rect = props.parentElement.getBoundingClientRect();
    canvas.style.setProperty('--dpr', '' + dpr());
    overlayHandle.update({
      ...getOverlaySize(rect),
      backgroundColor,
      particleColor,
      rects: spanRects
    });
  };
  const pushGlyphs = () => {
    if(!overlayHandle || !spanRects.length) return;
    const rect = props.parentElement.getBoundingClientRect();
    const {width, height} = getOverlaySize(rect);
    const text = Array.from(props.messageElement.querySelectorAll('.spoiler-text'), (span) => span.textContent).join('\n');
    const key = width + 'x' + height + ':' + text + ':' +
      spanRects.map((spanRect) => Math.round(spanRect.left) + ',' + Math.round(spanRect.top) + ',' + Math.round(spanRect.width)).join(';');
    if(key === glyphsKey) return;

    glyphsKey = key;
    const bitmap = drawGlyphMask(props.messageElement, rect, width, height, dpr());
    if(bitmap) overlayHandle.glyphs(bitmap);
  };
  const scheduleRetry = () => {
    if(spanRects.length || failTimeout) return;
    failTimeout = window.setTimeout(() => {
      failTimeout = undefined;
      if(!spanRects.length) update();
    }, 3000);
  };
  const update = () => {
    if(disposed) return;
    updateCanvasSize();
    updateSpanRects();
    updateColors();
    pushOverlayState();
    updateCanvasVisibility();
    scheduleRetry();
  };
  const resetBeforeResize = () => {
    if(useWorker) overlayHandle?.clear();
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
    spanRects = [];
    updateCanvasVisibility();
  };
  const settleResize = debounce(() => {
    resizing = false;
    updateCanvasVisibility();
  }, 200, false, true);
  const onResize = () => {
    if(disposed) return;
    resizing = true;
    settleResize();
    update();
    if(!useWorker) draw();
  };
  const timesDpr = (...values) => values.map((value) => value * dpr());
  const drawSpoilerRects = () => {
    const {sourceCanvas} = rendererInitResult || {};
    for(const rect of spanRects) {
      const x = rect.left;
      const y = Math.max(0, rect.top);
      const dw = rect.width;
      const dh = rect.height;
      ctx.fillStyle = rect.color || backgroundColor;
      ctx.fillRect(...timesDpr(x, y, dw, dh));
      if(!sourceCanvas) continue;
      offScreenCtx.clearRect(...timesDpr(x, y, dw, dh));
      if(!clickCoordinates) {
        drawImageFromSource(offScreenCtx, sourceCanvas, ...timesDpr(x, y, dw, dh, x, y, dw, dh));
      } else {
        const scaledProgress = Math.pow(unwrapProgress, 2) * 0.4;
        drawImageFromSource(
          offScreenCtx,
          sourceCanvas,
          ...timesDpr(
            x + (clickCoordinates[0] - x) * scaledProgress,
            y + (clickCoordinates[1] - y) * scaledProgress,
            dw * (1 - scaledProgress),
            dh * (1 - scaledProgress),
            x,
            y,
            dw,
            dh
          )
        );
      }
      offScreenCtx.globalCompositeOperation = 'source-atop';
      offScreenCtx.fillStyle = particleColor;
      offScreenCtx.fillRect(...timesDpr(x, y, dw, dh));
      offScreenCtx.globalCompositeOperation = 'source-over';
      ctx.drawImage(offScreenCanvas, ...timesDpr(x, y, dw, dh, x, y, dw, dh));
    }
  };
  const drawClippingCircle = () => {
    if(!clickCoordinates || !maxDist) return;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'white';
    ctx.shadowBlur = maxDist / 3.5 * dpr() * unwrapProgress;
    ctx.shadowColor = 'white';
    ctx.beginPath();
    ctx.arc(...timesDpr(clickCoordinates[0], clickCoordinates[1], maxDist * unwrapProgress), 0, 2 * Math.PI);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
  };
  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawSpoilerRects();
    drawClippingCircle();
  }
  const setUnwrapProgress = (value) => {
    unwrapProgress = value;
    updateCanvasVisibility();
  };
  const returnToInitial = () => {
    cancelAnimation?.();
    window.clearTimeout(unwrapTimeout);
    if(unwrapProgress !== 1) {
      overlayHandle?.wrap(200);
      cancelAnimation = animateValue(unwrapProgress, 0, 200, setUnwrapProgress, {
        onEnd: () => {
          clickCoordinates = undefined;
          maxDist = undefined;
        }
      });
    } else {
      overlayHandle?.reset();
      unwrapProgress = 0;
      clickCoordinates = undefined;
      maxDist = undefined;
      updateCanvasVisibility();
      if(!useWorker && rendererInitResult?.animation.paused) animate(draw);
    }
  };
  const onMessageClick = (event) => {
    if(!isMouseCloseToAnySpoilerElement(event, props.parentElement, spanRects) || unwrapProgress) return;
    event.stopImmediatePropagation();
    event.stopPropagation();
    event.preventDefault();
    const rect = props.parentElement.getBoundingClientRect();
    clickCoordinates = [event.clientX - rect.left, event.clientY - rect.top];
    maxDist = computeMaxDistToMargin(event, rect, spanRects) + 20;
    props.messageElement.classList.remove('is-hovering-spoiler');
    pushGlyphs();
    const duration = getTimeForDist(maxDist, useWorker);
    overlayHandle?.unwrap(clickCoordinates, maxDist, duration);
    cancelAnimation = animateValue(0, 1, duration, setUnwrapProgress, {
      easing: UnwrapEasing,
      onEnd: () => {
        unwrapTimeout = window.setTimeout(returnToInitial, UNWRAPPED_TIMEOUT_MS);
      }
    });
  };
  const onMessageHover = (event) => {
    if(unwrapProgress) return;
    props.messageElement.classList.toggle(
      'is-hovering-spoiler',
      isMouseCloseToAnySpoilerElement(event, props.parentElement, spanRects)
    );
  };
  const onMessageOut = () => props.messageElement.classList.remove('is-hovering-spoiler');
  const onChatBackgroundSet = () => {
    resetBeforeResize();
    window.setTimeout(() => {
      update();
      if(!useWorker) draw();
    }, 200);
  };
  const attachRenderer = async() => {
    if(useWorker) {
      const initResult = DotRenderer.attachTextSpoilerOverlay({
        animationGroup: props.animationGroup,
        canvas,
        middleware: rendererMiddleware.get()
      });
      overlayHandle = initResult.overlay;
      await initResult.readyResult;
      if(disposed) return;
      rendererInitResult = initResult;
      update();
      return;
    }
    const initResult = DotRenderer.attachTextSpoilerTarget({
      animationGroup: props.animationGroup,
      canvas,
      draw,
      middleware: rendererMiddleware.get()
    });
    await initResult.readyResult;
    if(disposed) return;
    rendererInitResult = initResult;
    updateCanvasSize();
    updateCanvasVisibility();
  };

  const controls = {
    update() {
      update();
      if(!useWorker) draw();
    }
  };
  overlayControls.set(element, controls);

  const unobserve = observeResize(props.parentElement, onResize);
  listenerSetter.add(props.messageElement)('click', onMessageClick, true);
  listenerSetter.add(props.messageElement)('mousemove', onMessageHover);
  listenerSetter.add(props.messageElement)('mouseout', onMessageOut);
  listenerSetter.add(rootScope)('chat_background_set', onChatBackgroundSet);
  listenerSetter.add(rootScope)('theme_changed', () => window.setTimeout(update, 200));
  update();
  void attachRenderer();

  const dispose = () => {
    if(disposed) return;
    disposed = true;
    overlayControls.delete(element);
    cancelAnimation?.();
    window.clearTimeout(unwrapTimeout);
    window.clearTimeout(failTimeout);
    window.clearTimeout(showTimeout);
    settleResize.clearTimeout();
    listenerSetter.removeAll();
    unobserve();
    rendererMiddleware.destroy();
    log('cleaning-up', props.mid);
  };
  return {controls, dispose, element};
}
