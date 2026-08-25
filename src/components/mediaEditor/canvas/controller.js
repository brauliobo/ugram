import clamp from '@helpers/number/clamp';
import {isMediaEditorEditableTarget} from '@components/mediaEditor/controller';

export const MEDIA_EDITOR_CANVAS_PHONE_MAX_WIDTH = 800;

export function deriveMediaEditorCanvasLayout(width, height, direction = 'ltr') {
  return {
    direction: direction === 'rtl' ? 'rtl' : 'ltr',
    height: Math.max(0, height),
    mode: width <= MEDIA_EDITOR_CANVAS_PHONE_MAX_WIDTH ? 'phone' : 'tablet',
    width: Math.max(0, width)
  };
}

function normalizedPoint(event, element) {
  const bounds = element.getBoundingClientRect();
  return {
    client: [event.clientX, event.clientY],
    normalized: [
      clamp((event.clientX - bounds.left) / Math.max(bounds.width, 1), 0, 1),
      clamp((event.clientY - bounds.top) / Math.max(bounds.height, 1), 0, 1)
    ],
    pointerId: event.pointerId,
    pointerType: event.pointerType || 'mouse',
    pressure: event.pressure || (event.buttons ? 0.5 : 0)
  };
}

export function createMediaEditorCanvasController(options = {}) {
  const cleanups = [];
  const listeners = new Set();
  const activePointers = new Map();
  const resourceCleanups = new Set();
  let disposed = false;
  let layout = deriveMediaEditorCanvasLayout(
    options.width ?? 0,
    options.height ?? 0,
    options.direction
  );
  let state = {
    activeTool: options.activeTool || 'adjustments',
    canvasSize: [layout.width, layout.height],
    direction: layout.direction,
    dragging: false,
    mode: layout.mode,
    pixelRatio: Math.max(1, options.pixelRatio || 1),
    transform: {
      flip: options.transform?.flip ? [...options.transform.flip] : [1, 1],
      rotation: options.transform?.rotation || 0,
      scale: options.transform?.scale || 1,
      translation: options.transform?.translation ? [...options.transform.translation] : [0, 0]
    }
  };

  const snapshot = () => ({
    ...state,
    canvasSize: [...state.canvasSize],
    transform: {
      ...state.transform,
      flip: [...state.transform.flip],
      translation: [...state.transform.translation]
    }
  });
  const notify = () => {
    if(disposed) return;
    const next = snapshot();
    listeners.forEach(listener => listener(next));
  };
  const updateTransform = transform => {
    if(disposed) return false;
    state = {...state, transform: {...state.transform, ...transform}};
    options.onTransform?.(snapshot().transform);
    notify();
    return true;
  };
  const dispatchPointer = (phase, event, surface) => {
    const point = normalizedPoint(event, surface);
    options.onScenePointer?.({
      ...point,
      originalEvent: event,
      phase,
      tool: state.activeTool
    });
    return point;
  };

  const controller = {
    getState: snapshot,
    subscribe(listener) {
      if(disposed) return () => {};
      listeners.add(listener);
      listener(snapshot());
      return () => listeners.delete(listener);
    },
    setActiveTool(activeTool) {
      if(disposed || state.activeTool === activeTool) return false;
      state = {...state, activeTool};
      notify();
      return true;
    },
    setDirection(direction) {
      if(disposed) return;
      layout = deriveMediaEditorCanvasLayout(layout.width, layout.height, direction);
      state = {...state, direction: layout.direction};
      notify();
    },
    setSize(width, height) {
      if(disposed) return;
      layout = deriveMediaEditorCanvasLayout(width, height, state.direction);
      state = {...state, canvasSize: [layout.width, layout.height], mode: layout.mode};
      options.onResize?.({height: layout.height, pixelRatio: state.pixelRatio, width: layout.width});
      notify();
    },
    setTransform(transform) {
      return updateTransform({
        ...transform,
        flip: transform.flip ? [...transform.flip] : state.transform.flip,
        translation: transform.translation ? [...transform.translation] : state.transform.translation
      });
    },
    registerResource(cleanup) {
      if(disposed) {
        cleanup();
        return () => {};
      }
      resourceCleanups.add(cleanup);
      return () => resourceCleanups.delete(cleanup);
    },
    registerCanvas(canvas) {
      return controller.registerResource(() => {
        canvas.width = 1;
        canvas.height = 1;
      });
    },
    registerWebGL(gl) {
      return controller.registerResource(() => gl.getExtension('WEBGL_lose_context')?.loseContext());
    },
    rotate(delta = Math.PI / 2) {
      return updateTransform({rotation: state.transform.rotation + delta});
    },
    flip(axis = 'horizontal') {
      const flip = [...state.transform.flip];
      flip[axis === 'vertical' ? 1 : 0] *= -1;
      return updateTransform({flip});
    },
    handleKeydown(event) {
      if(disposed || event.defaultPrevented || isMediaEditorEditableTarget(event.target)) return false;
      const key = event.key?.toLowerCase();
      const step = event.shiftKey ? 10 : 1;
      let handled = true;
      if(key === 'arrowleft') options.onSceneNudge?.([state.direction === 'rtl' ? step : -step, 0]);
      else if(key === 'arrowright') options.onSceneNudge?.([state.direction === 'rtl' ? -step : step, 0]);
      else if(key === 'arrowup') options.onSceneNudge?.([0, -step]);
      else if(key === 'arrowdown') options.onSceneNudge?.([0, step]);
      else if(key === 'delete' || key === 'backspace') options.onSceneDelete?.();
      else handled = false;
      if(handled) event.preventDefault?.();
      return handled;
    },
    start({keyboardTarget, resizeObserverFactory, surface} = {}) {
      if(disposed || !surface) return;
      const onPointerDown = event => {
        if(event.button !== undefined && event.button !== 0) return;
        activePointers.set(event.pointerId, dispatchPointer('start', event, surface));
        surface.setPointerCapture?.(event.pointerId);
        state = {...state, dragging: true};
        notify();
      };
      const onPointerMove = event => {
        if(!activePointers.has(event.pointerId)) return;
        activePointers.set(event.pointerId, dispatchPointer('move', event, surface));
      };
      const finishPointer = event => {
        if(!activePointers.has(event.pointerId)) return;
        dispatchPointer(event.type === 'pointercancel' ? 'cancel' : 'end', event, surface);
        activePointers.delete(event.pointerId);
        surface.releasePointerCapture?.(event.pointerId);
        state = {...state, dragging: activePointers.size > 0};
        notify();
      };
      surface.addEventListener('pointerdown', onPointerDown);
      surface.addEventListener('pointermove', onPointerMove);
      surface.addEventListener('pointerup', finishPointer);
      surface.addEventListener('pointercancel', finishPointer);
      cleanups.push(() => {
        surface.removeEventListener('pointerdown', onPointerDown);
        surface.removeEventListener('pointermove', onPointerMove);
        surface.removeEventListener('pointerup', finishPointer);
        surface.removeEventListener('pointercancel', finishPointer);
      });

      if(keyboardTarget) {
        const listener = event => controller.handleKeydown(event);
        keyboardTarget.addEventListener('keydown', listener);
        cleanups.push(() => keyboardTarget.removeEventListener('keydown', listener));
      }

      const updateSize = () => {
        const bounds = surface.getBoundingClientRect();
        controller.setSize(bounds.width, bounds.height);
      };
      updateSize();
      if(resizeObserverFactory) {
        const observer = resizeObserverFactory(updateSize);
        observer.observe(surface);
        cleanups.push(() => observer.disconnect());
      }
    },
    dispose() {
      if(disposed) return;
      disposed = true;
      cleanups.splice(0).forEach(cleanup => cleanup());
      resourceCleanups.forEach(cleanup => cleanup());
      resourceCleanups.clear();
      activePointers.clear();
      listeners.clear();
      options.onDispose?.();
    }
  };

  return controller;
}
