import {batch, createEffect, createMemo, createSignal, onCleanup, onMount} from 'solid-js';
import {render} from 'solid-js/web';

import {animateValue} from '@helpers/animateValue';
import {animate} from '@helpers/animation';
import ListenerSetter from '@helpers/listenerSetter';
import debounce from '@helpers/schedulers/debounce';
import createMiddleware from '@helpers/solid/createMiddleware';
import {logger} from '@lib/logger';
import {useHotReloadGuard} from '@lib/solidjs/hotReloadGuard';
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

function MessageSpoilerOverlay(props) {
  const {rootScope} = useHotReloadGuard();

  const useWorker = BluffSpoilerController.isWorkerSimSupported();
  let overlayHandle;

  const [spanRects, setSpanRects] = createSignal([]);
  const [backgroundColor, setBackgroundColor] = createSignal('transparent');
  const [particleColor, setParticleColor] = createSignal(getParticleColor());
  const [unwrapProgress, setUnwrapProgress] = createSignal(0);
  const [clickCoordinates, setClickCoordinates] = createSignal();
  const [maxDist, setMaxDist] = createSignal();
  const [rendererInitResult, setRendererInitResult] = createSignal();
  const [resizing, setResizing] = createSignal(false);

  const dpr = createMemo(() => rendererInitResult()?.dpr || window.devicePixelRatio);

  const controls = {
    update() {
      update();
      if(!useWorker) draw();
    }
  };

  props.controlsRef(controls);

  let glyphsKey;
  let unwrapTimeout;
  let cancelAnimation;

  onMount(() => {
    update();

    const listenerSetter = new ListenerSetter();
    const unobserve = observeResize(props.parentElement, onResize);

    listenerSetter.add(props.messageElement)('click', onMessageClick, true);
    listenerSetter.add(props.messageElement)('mousemove', onMessageHover);
    listenerSetter.add(props.messageElement)('mouseout', onMessageOut);
    listenerSetter.add(rootScope)('chat_background_set', onChatBackgroundSet);

    listenerSetter.add(rootScope)('theme_changed', () => {
      setTimeout(() => {
        update();
      }, 200);
    });

    attachDotRendererTarget();

    onCleanup(() => {
      cancelAnimation?.();
      window.clearTimeout(unwrapTimeout);
      settleResize.clearTimeout();
      listenerSetter.removeAll();
      unobserve();

      log('cleaning-up', props.mid);
    });
  });

  const canShowSpoilers = createMemo(() => rendererInitResult() && spanRects().length);

  createEffect(() => {
    if(!canShowSpoilers() || resizing()) return;
    const timeout = window.setTimeout(() => {
      props.parentElement.closest('.spoilers-container')?.classList.add('can-show-spoiler-text');
    }, 400);
    onCleanup(() => window.clearTimeout(timeout));
  });

  createEffect(() => {
    if((!spanRects().length || resizing()) && unwrapProgress() === 0) {
      props.parentElement.closest('.spoilers-container')?.classList.remove('can-show-spoiler-text');
    }
  });

  let failTimeout;
  createEffect(() => {
    if(spanRects().length) return;

    failTimeout ||= window.setTimeout(() => {
      failTimeout = undefined;
      if(spanRects().length) return;

      update();
    }, 3000);

    onCleanup(() => {
      if(failTimeout) window.clearTimeout(failTimeout);
    });
  });

  const canvas = (
    <canvas
      class="message-spoiler-overlay__canvas"
      classList={{
        'message-spoiler-overlay__canvas--hidden': unwrapProgress() === 1 || !canShowSpoilers(),
        'message-spoiler-overlay__canvas--committed-size': useWorker
      }}
    />
  );
  const ctx = useWorker ? undefined : canvas.getContext('2d');

  const offScreenCanvas = useWorker ? undefined : (<canvas />);
  const offScreenCtx = offScreenCanvas?.getContext('2d');

  async function attachDotRendererTarget() {
    const middlewareHelper = createMiddleware();

    onCleanup(() => {
      middlewareHelper.destroy();
    });

    if(useWorker) {
      const initResult = DotRenderer.attachTextSpoilerOverlay({
        animationGroup: props.animationGroup,
        canvas,
        middleware: middlewareHelper.get()
      });
      overlayHandle = initResult.overlay;
      await initResult.readyResult;

      setRendererInitResult(initResult);
      update();
      return;
    }

    const initResult = DotRenderer.attachTextSpoilerTarget({
      animationGroup: props.animationGroup,
      canvas,
      draw,
      middleware: middlewareHelper.get()
    });
    await initResult.readyResult;

    setRendererInitResult(initResult);
  }

  function update() {
    batch(() => {
      updateCanvasSize();
      updateSpanRects();
      updateColors();
    });

    pushOverlayState();
  }

  function pushOverlayState() {
    if(!overlayHandle) return;

    const rect = props.parentElement.getBoundingClientRect();
    canvas.style.setProperty('--dpr', '' + dpr());

    overlayHandle.update({
      ...getOverlaySize(rect, dpr()),
      rects: spanRects(),
      backgroundColor: backgroundColor(),
      particleColor: particleColor()
    });
  }

  function pushGlyphs() {
    const rects = spanRects();
    if(!overlayHandle || !rects.length) return;

    const rect = props.parentElement.getBoundingClientRect();
    const {width, height} = getOverlaySize(rect, dpr());
    const key = buildSpoilerGlyphsKey(props.messageElement, rects, width, height);
    if(key === glyphsKey) return;

    glyphsKey = key;
    const bitmap = drawGlyphMask(props.messageElement, rect, width, height, dpr());
    if(bitmap) overlayHandle.glyphs(bitmap);
  }

  const settleResize = debounce(() => setResizing(false), 200, false, true);
  function onResize() {
    setResizing(true);
    settleResize();
    update();
    if(!useWorker) draw();
  }

  function resetBeforeResize() {
    if(useWorker) overlayHandle?.clear();
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
    setSpanRects([]);
  }

  createEffect(() => {
    updateCanvasSize();
  });

  function updateCanvasSize() {
    if(useWorker) return;

    const rect = props.parentElement.getBoundingClientRect();

    offScreenCanvas.width =
    canvas.width = rect.width * dpr();

    offScreenCanvas.height =
    canvas.height = rect.height * dpr();
  }

  function updateSpanRects() {
    setSpanRects(getSpoilerSpanRects(props.messageElement, props.parentElement));
  }

  function updateColors() {
    batch(() => {
      setBackgroundColor(getOverlayBackgroundColor(props.messageElement));
      setParticleColor(getParticleColor());
    });
  }

  function onMessageClick(e) {
    if(!isMouseCloseToAnySpoilerElement(e, props.parentElement, spanRects())) return;

    if(unwrapProgress()) {
      return;
    }

    e.stopImmediatePropagation();
    e.stopPropagation();
    e.preventDefault();

    const rect = props.parentElement.getBoundingClientRect();

    setClickCoordinates([e.clientX - rect.left, e.clientY - rect.top]);
    setMaxDist(computeMaxDistToMargin(e, rect, spanRects() || []) + 20);

    props.messageElement.classList.remove('is-hovering-spoiler');

    pushGlyphs();

    overlayHandle?.unwrap(clickCoordinates(), maxDist(), getTimeForDist(maxDist(), useWorker));

    cancelAnimation = animateValue(0, 1, getTimeForDist(maxDist(), useWorker), setUnwrapProgress, {
      easing: UnwrapEasing,
      onEnd: () => {
        unwrapTimeout = window.setTimeout(() => {
          returnToInitial();
        }, UNWRAPPED_TIMEOUT_MS);
      }
    });
  }

  function onMessageHover(e) {
    if(unwrapProgress()) return;
    props.messageElement.classList.toggle(
      'is-hovering-spoiler',
      isMouseCloseToAnySpoilerElement(e, props.parentElement, spanRects())
    );
  }

  function onMessageOut() {
    props.messageElement.classList.remove('is-hovering-spoiler');
  }

  function returnToInitial() {
    cancelAnimation?.();
    window.clearTimeout(unwrapTimeout);

    if(unwrapProgress() !== 1) {
      overlayHandle?.wrap(200);
      cancelAnimation = animateValue(unwrapProgress(), 0, 200, setUnwrapProgress, {
        onEnd: () => {
          batch(() => {
            setClickCoordinates();
            setMaxDist();
          });
        }
      });
    } else {
      overlayHandle?.reset();
      batch(() => {
        setUnwrapProgress(0);
        setClickCoordinates();
        setMaxDist();
      });
      if(!useWorker && rendererInitResult()?.animation.paused) {
        animate(() => {
          draw();
        });
      }
    }
  }

  function onChatBackgroundSet() {
    resetBeforeResize();
    setTimeout(() => {
      update();
      if(!useWorker) draw();
    }, 200);
  }

  function draw() {
    const currentDpr = dpr();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawSpoilerRects({
      ctx,
      offScreenCtx,
      offScreenCanvas,
      spanRects: spanRects(),
      backgroundColor: backgroundColor(),
      particleColor: particleColor(),
      sourceCanvas: rendererInitResult()?.sourceCanvas,
      clickCoordinates: clickCoordinates(),
      unwrapProgress: unwrapProgress(),
      dpr: currentDpr
    });
    drawSpoilerClippingCircle({
      ctx,
      clickCoordinates: clickCoordinates(),
      maxDist: maxDist(),
      unwrapProgress: unwrapProgress(),
      dpr: currentDpr
    });
  }

  return <>{canvas}</>;
}

const overlayControls = new WeakMap();

export function updateMessageSpoilerOverlays(root) {
  root.querySelectorAll('.message-spoiler-overlay').forEach((element) => overlayControls.get(element)?.update());
}

export function createMessageSpoilerOverlay(props, HotReloadGuardProvider) {
  const element = document.createElement('div');
  element.classList.add('message-spoiler-overlay');

  let controls;

  const disposeRender = render(
    () => (
      <HotReloadGuardProvider>
        <MessageSpoilerOverlay
          parentElement={element}
          controlsRef={(value) => {
            controls = value;
            overlayControls.set(element, value);
          }}
          {...props}
        />
      </HotReloadGuardProvider>
    ),
    element
  );

  return {
    element,
    get controls() {
      return controls;
    },
    dispose: () => {
      overlayControls.delete(element);
      disposeRender();
    }
  };
}
