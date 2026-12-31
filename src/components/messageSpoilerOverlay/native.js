import {animateValue} from '@helpers/animateValue';
import {animate} from '@helpers/animation';
import ListenerSetter from '@helpers/listenerSetter';
import debounce from '@helpers/schedulers/debounce';
import {logger} from '@lib/logger';
import {uiEvents, UI_EVENTS} from '@/ui/uiEvents';
import {hostEvents, HOST_EVENTS} from '@/host';
import BluffSpoilerController from '@components/bluffSpoilerController';
import DotRenderer from '@components/dotRenderer';
import {observeResize} from '@components/resizeObserver';
import drawGlyphMask from '@components/messageSpoilerOverlay/glyphMask';
import {
  buildSpoilerGlyphsKey,
  computeMaxDistToMargin,
  drawSpoilerClippingCircle,
  drawSpoilerRects,
  getOverlayBackgroundColor,
  getOverlaySize,
  getParticleColor,
  getSpoilerSpanRects,
  getTimeForDist,
  isMouseCloseToAnySpoilerElement,
  UnwrapEasing,
  UNWRAPPED_TIMEOUT_MS
} from '@components/messageSpoilerOverlay/utils';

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
  const updateCanvasSize = (rect = props.parentElement.getBoundingClientRect()) => {
    if(useWorker) return;
    offScreenCanvas.width = canvas.width = rect.width * dpr();
    offScreenCanvas.height = canvas.height = rect.height * dpr();
  };
  const updateSpanRects = (rect) => {
    spanRects = getSpoilerSpanRects(props.messageElement, props.parentElement, rect);
  };
  const updateColors = () => {
    backgroundColor = getOverlayBackgroundColor(props.messageElement);
    particleColor = getParticleColor();
  };
  const pushOverlayState = (rect = props.parentElement.getBoundingClientRect()) => {
    if(!overlayHandle) return;
    canvas.style.setProperty('--dpr', '' + dpr());
    overlayHandle.update({
      ...getOverlaySize(rect, dpr()),
      backgroundColor,
      particleColor,
      rects: spanRects
    });
  };
  const pushGlyphs = () => {
    if(!overlayHandle || !spanRects.length) return;
    const rect = props.parentElement.getBoundingClientRect();
    const {width, height} = getOverlaySize(rect, dpr());
    const key = buildSpoilerGlyphsKey(props.messageElement, spanRects, width, height);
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
    const rect = props.parentElement.getBoundingClientRect();
    updateSpanRects(rect);
    updateColors();
    updateCanvasSize(rect);
    pushOverlayState(rect);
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
  function draw() {
    const currentDpr = dpr();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawSpoilerRects({
      ctx,
      offScreenCtx,
      offScreenCanvas,
      spanRects,
      backgroundColor,
      particleColor,
      sourceCanvas: rendererInitResult?.sourceCanvas,
      clickCoordinates,
      unwrapProgress,
      dpr: currentDpr
    });
    drawSpoilerClippingCircle({
      ctx,
      clickCoordinates,
      maxDist,
      unwrapProgress,
      dpr: currentDpr
    });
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
  listenerSetter.own(uiEvents.on(UI_EVENTS.CHAT_BACKGROUND_SET, onChatBackgroundSet));
  listenerSetter.own(hostEvents.on(HOST_EVENTS.THEME_CHANGED, () => window.setTimeout(update, 200)));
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
