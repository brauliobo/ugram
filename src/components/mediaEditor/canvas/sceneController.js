import {mediaEditorAdjustmentConfig} from '@components/mediaEditor/adjustmentConfig';
import BrushPainter from '@components/mediaEditor/canvas/brushPainter';
import {
  deriveMediaEditorFinalTransform,
  duplicateMediaEditorLayer,
  commitMediaEditorCropResize,
  fitMediaEditorTransformToCrop,
  flipMediaEditorImage,
  getMediaEditorCropRect,
  getMediaEditorCropViewport,
  getMediaEditorFineRotation,
  normalizeMediaEditorPoint,
  normalizeMediaEditorRotation,
  processMediaEditorPoint,
  resizeMediaEditorCrop,
  resizeMediaEditorLayer,
  rotateMediaEditorQuarter,
  rotationFromMediaEditorWheel
} from '@components/mediaEditor/canvas/sceneGeometry';
import {createMediaStateHistoryBatch, HistoryItem} from '@components/mediaEditor/history';
import {cleanupWebGl, distance, fontInfoMap, getContrastColor, snapToAvailableQuality} from '@components/mediaEditor/utils';
import {draw} from '@components/mediaEditor/webgl/draw';
import {initWebGL} from '@components/mediaEditor/webgl/initWebGL';
import {getMiddleware} from '@helpers/middleware';

const cloneLayer = layer => ({
  ...layer,
  position: [...layer.position],
  textInfo: layer.textInfo ? {...layer.textInfo} : undefined,
  textRenderingInfo: layer.textRenderingInfo ? structuredClone(layer.textRenderingInfo) : undefined
});

const hasLayerPlacementChanged = (layer, previous) =>
  layer.rotation !== previous.rotation ||
  layer.scale !== previous.scale ||
  layer.position.some((value, index) => value !== previous.position[index]);

const disposePayloadMedia = payload => {
  payload?.media.video?.pause?.();
  payload?.media.video?.removeAttribute?.('src');
};

const transformHistoryKeys = ['currentImageRatio', 'flip', 'rotation', 'scale', 'translation'];
const cloneHistoryValue = value => value instanceof Array ? [...value] : value;

export function createTextLayerRenderingInfo(element, alignment) {
  const lines = Array.from(element.children).map(child => {
    let left = 0;
    if(alignment === 'center') left = (element.clientWidth - child.clientWidth) / 2;
    else if(alignment === 'right') left = element.clientWidth - child.clientWidth;
    return {content: child.innerText, height: child.clientHeight, left, right: left + child.clientWidth};
  });
  return {height: element.parentElement.clientHeight, lines, width: element.parentElement.clientWidth};
}

export function getTextLayerStyle(layer) {
  const info = layer.textInfo;
  const font = fontInfoMap[info.font];
  return {
    '--align-items': {center: 'center', left: 'start', right: 'end'}[info.alignment],
    color: info.style === 'normal' ? info.color : getContrastColor(info.color),
    fontFamily: font.fontFamily,
    fontSize: `${info.size}px`,
    fontWeight: font.fontWeight
  };
}

export function createMediaEditorSceneController(options) {
  const listeners = new Set();
  const cleanups = [];
  const stickerCleanups = new Map();
  let disposed = false;
  let gl;
  let imageCanvas;
  let brushCanvas;
  let brushPainter;
  let payload;
  let activeBrush;
  let activeCrop;
  let activeLayer;
  let activeRotation;
  let activeText;
  let animationFrame;
  let cropRect;
  let cropProgress = options.editorState.currentTab === 'crop' ? 1 : 0;
  let direction = options.direction === 'rtl' ? 'rtl' : 'ltr';

  const createBrushPainter = options.createBrushPainter || (painterOptions => new BrushPainter(painterOptions));
  const drawWebGL = options.drawWebGL || draw;
  const initializeWebGL = options.initializeWebGL || initWebGL;

  const getTransform = () => deriveMediaEditorFinalTransform({
    canvasSize: options.editorState.canvasSize,
    cropProgress,
    mediaSize: options.editorState.mediaSize,
    mediaState: options.mediaState,
    pixelRatio: options.editorState.pixelRatio
  }) || options.editorState.finalTransform;
  const processedLayer = layer => {
    const transform = getTransform();
    return {
      position: processMediaEditorPoint(layer.position, options.editorState.canvasSize, options.editorState.pixelRatio, transform, false),
      rotation: layer.rotation + options.mediaState.rotation,
      scale: transform.scale / options.editorState.pixelRatio * layer.scale
    };
  };
  const snapshot = () => {
    const transform = getTransform();
    const fineRotation = getMediaEditorFineRotation(options.mediaState.rotation);
    return {
      activeTool: options.editorState.currentTab,
      brush: {...options.editorState.currentBrush},
      cropProgress,
      cropRect: {...(cropRect || getMediaEditorCropRect(options.editorState.canvasSize, options.mediaState.currentImageRatio))},
      direction,
      fineRotation,
      isAdjusting: options.editorState.isAdjusting,
      isMoving: options.editorState.isMoving,
      layers: options.mediaState.resizableLayers.map(layer => ({...cloneLayer(layer), processed: processedLayer(layer)})),
      pixelRatio: options.editorState.pixelRatio,
      previewBrushSize: options.editorState.previewBrushSize,
      rotation: options.mediaState.rotation,
      rotationWheelOffset: -fineRotation / Math.PI * 180 / 15 * 42,
      selectedLayerId: options.editorState.selectedResizableLayer,
      transform: {...transform, flip: [...transform.flip], translation: [...transform.translation]}
    };
  };
  const notify = () => {
    if(disposed || !options.editorState.canvasSize) return;
    const transform = getTransform();
    Object.assign(options.editorState.finalTransform, transform);
    redrawImage();
    redrawBrushes();
    const state = snapshot();
    listeners.forEach(listener => listener(state));
    options.onChange?.(state);
  };
  const mutate = callback => {
    if(disposed) return false;
    callback();
    notify();
    return true;
  };
  const pushHistory = item => options.actions?.pushToHistory?.(item);
  const getTransformHistoryState = () => Object.fromEntries(
    transformHistoryKeys.map(key => [key, cloneHistoryValue(options.mediaState[key])])
  );
  const pushTransformHistory = previous => {
    const items = transformHistoryKeys.flatMap(key => {
      const next = cloneHistoryValue(options.mediaState[key]);
      return JSON.stringify(previous[key]) === JSON.stringify(next) ? [] : [{
        newValue: next,
        oldValue: previous[key],
        path: [key]
      }];
    });
    if(items.length) pushHistory(items.length === 1 ? items[0] : createMediaStateHistoryBatch(items));
  };
  const findLayer = id => options.mediaState.resizableLayers.find(layer => layer.id === id);
  const pushLayerHistory = (layer, oldValue) => {
    const index = options.mediaState.resizableLayers.findIndex(value => value.id === layer.id);
    pushHistory({
      findBy: {id: layer.id},
      newValue: cloneLayer(layer),
      oldValue,
      path: ['resizableLayers', index]
    });
  };
  const redrawImage = video => {
    if(!gl || !payload) return;
    if(video) {
      gl.bindTexture(gl.TEXTURE_2D, payload.texture);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, video);
    }
    const transform = getTransform();
    drawWebGL(gl, payload, {
      ...transform,
      imageSize: [payload.media.width, payload.media.height],
      ...Object.fromEntries(mediaEditorAdjustmentConfig.map(({key, to100}) => [key, options.mediaState.adjustments[key] / (to100 ? 100 : 50)]))
    });
  };
  const processLine = line => {
    const transform = getTransform();
    return {
      ...line,
      points: line.points.map(point => processMediaEditorPoint(point, options.editorState.canvasSize, options.editorState.pixelRatio, transform)),
      size: line.size * transform.scale
    };
  };
  const redrawBrushes = () => {
    if(!brushPainter || activeBrush) return;
    brushPainter.clear();
    brushPainter.saveLastLine();
    options.mediaState.brushDrawnLines.forEach(line => brushPainter.drawLine(processLine(line)));
  };
  const updateCropAnimation = target => {
    const started = performance.now();
    const initial = cropProgress;
    cancelAnimationFrame(animationFrame);
    const frame = now => {
      cropProgress = initial + (target - initial) * Math.min(1, (now - started) / 200);
      notify();
      if(cropProgress !== target) animationFrame = requestAnimationFrame(frame);
      else options.editorState.isMoving = false;
    };
    options.editorState.isMoving = true;
    animationFrame = requestAnimationFrame(frame);
  };

  const controller = {
    getState: snapshot,
    subscribe(listener) {
      if(disposed) return () => {};
      listeners.add(listener);
      listener(snapshot());
      return () => listeners.delete(listener);
    },
    refresh() {
      const target = options.editorState.currentTab === 'crop' ? 1 : 0;
      if(target !== cropProgress && !options.editorState.isMoving) updateCropAnimation(target);
      else notify();
    },
    setViewport({activeTool, canvasSize, direction: nextDirection, pixelRatio}) {
      if(disposed) return false;
      const previousTool = options.editorState.currentTab;
      options.editorState.canvasSize = [...canvasSize];
      options.editorState.pixelRatio = pixelRatio;
      options.editorState.currentTab = activeTool;
      direction = nextDirection === 'rtl' ? 'rtl' : 'ltr';
      if(previousTool !== activeTool) options.editorState.selectedResizableLayer = undefined;
      cropRect = getMediaEditorCropRect(canvasSize, options.mediaState.currentImageRatio || options.editorState.mediaRatio);
      controller.refresh();
      return true;
    },
    resizeCanvases() {
      if(disposed) return false;
      if(imageCanvas && brushCanvas) {
        brushPainter = createBrushPainter({imageCanvas, targetCanvas: brushCanvas});
        redrawBrushes();
      }
      redrawImage();
      return true;
    },
    async bindImageCanvas(canvas) {
      if(disposed || !canvas || imageCanvas === canvas) return;
      imageCanvas = canvas;
      options.editorState.imageCanvas = canvas;
      gl = canvas.getContext('webgl', {preserveDrawingBuffer: true});
      if(!gl) return;
      const middleware = getMiddleware();
      cleanups.push(() => middleware.destroy());
      payload = await initializeWebGL({
        gl,
        mediaSrc: options.mediaSrc,
        mediaType: options.mediaType,
        middleware,
        videoTime: options.mediaState.currentVideoTime
      });
      if(disposed) {
        disposePayloadMedia(payload);
        return;
      }
      options.editorState.renderingPayload = payload;
      options.editorState.mediaSize = [payload.media.width, payload.media.height];
      options.editorState.mediaRatio = payload.media.width / payload.media.height;
      if(!options.mediaState.currentImageRatio) {
        const ratio = options.isEditingForAvatar ? 1 : options.editorState.mediaRatio;
        options.mediaState.currentImageRatio = ratio;
        let viewport;
        if(options.isEditingForAvatar) {
          viewport = getMediaEditorCropViewport(options.editorState.canvasSize);
          const imageRect = getMediaEditorCropRect(options.editorState.canvasSize, options.editorState.mediaRatio);
          const cropRect = getMediaEditorCropRect(options.editorState.canvasSize, ratio);
          options.mediaState.scale = Math.max(cropRect.width / imageRect.width, cropRect.height / imageRect.height);
          options.editorState.fixedImageRatioKey = '1x1';
        }
        options.actions?.updateMediaStateClone?.(state => {
          state.currentImageRatio = ratio;
          if(options.isEditingForAvatar && viewport.width) state.scale = options.mediaState.scale;
        });
      }
      if(!options.mediaState.videoQuality) {
        const videoQuality = snapToAvailableQuality(payload.media.height);
        options.mediaState.videoQuality = videoQuality;
        options.actions?.updateMediaStateClone?.(state => state.videoQuality = videoQuality);
      }
      cropRect = getMediaEditorCropRect(options.editorState.canvasSize, options.mediaState.currentImageRatio);
      options.onImageReady?.(canvas, payload);
      notify();
    },
    bindBrushCanvas(canvas) {
      if(disposed || !canvas || brushCanvas === canvas) return;
      brushCanvas = canvas;
      options.editorState.brushCanvas = canvas;
      brushPainter = createBrushPainter({imageCanvas, targetCanvas: canvas});
      redrawBrushes();
    },
    drawVideoFrame(video) {
      redrawImage(video);
    },
    startBrush(event) {
      if(options.editorState.currentTab !== 'brush' || !brushCanvas || !brushPainter) return false;
      const bounds = brushCanvas.getBoundingClientRect();
      const point = normalizeMediaEditorPoint(
        [event.clientX - bounds.left, event.clientY - bounds.top],
        options.editorState.canvasSize,
        options.editorState.pixelRatio,
        getTransform()
      );
      activeBrush = {
        color: options.editorState.currentBrush.color,
        brush: options.editorState.currentBrush.brush,
        size: options.editorState.currentBrush.size * options.editorState.pixelRatio / getTransform().scale,
        points: [point],
        pointerId: event.pointerId
      };
      brushCanvas.setPointerCapture?.(event.pointerId);
      options.editorState.selectedResizableLayer = undefined;
      brushPainter.updateBlurredImage();
      brushPainter.previewLine(processLine(activeBrush));
      notify();
      return true;
    },
    moveBrush(event) {
      if(!activeBrush || activeBrush.pointerId !== event.pointerId) return false;
      const bounds = brushCanvas.getBoundingClientRect();
      const point = normalizeMediaEditorPoint(
        [event.clientX - bounds.left, event.clientY - bounds.top],
        options.editorState.canvasSize,
        options.editorState.pixelRatio,
        getTransform()
      );
      const previous = activeBrush.points.at(-1);
      if(distance(processMediaEditorPoint(previous, options.editorState.canvasSize, options.editorState.pixelRatio, getTransform()),
        processMediaEditorPoint(point, options.editorState.canvasSize, options.editorState.pixelRatio, getTransform())) >= Math.min(activeBrush.size, 12)) {
        activeBrush.points.push(point);
      } else activeBrush.points[activeBrush.points.length - 1] = point;
      brushPainter.previewLine(processLine(activeBrush));
      return true;
    },
    async endBrush(event) {
      if(!activeBrush || activeBrush.pointerId !== event.pointerId) return false;
      const line = activeBrush;
      activeBrush = undefined;
      if(line.brush === 'arrow') await brushPainter.animateArrowBrush(processLine(line));
      options.mediaState.brushDrawnLines.push(line);
      pushHistory({
        newValue: line,
        oldValue: HistoryItem.RemoveArrayItem,
        path: ['brushDrawnLines', options.mediaState.brushDrawnLines.length - 1]
      });
      brushPainter.saveLastLine();
      brushCanvas.releasePointerCapture?.(event.pointerId);
      notify();
      return true;
    },
    addText(clientPoint) {
      if(options.editorState.currentTab !== 'text') return false;
      const layer = {
        id: options.nextLayerId(),
        position: normalizeMediaEditorPoint(clientPoint, options.editorState.canvasSize, options.editorState.pixelRatio, getTransform()),
        rotation: -getTransform().rotation,
        scale: 1 / (getTransform().scale / options.editorState.pixelRatio),
        textInfo: {...options.editorState.currentTextLayerInfo},
        type: 'text'
      };
      return mutate(() => {
        options.mediaState.resizableLayers.push(layer);
        options.editorState.selectedResizableLayer = layer.id;
        pushHistory({newValue: layer, oldValue: HistoryItem.RemoveArrayItem, path: ['resizableLayers', options.mediaState.resizableLayers.length - 1]});
      });
    },
    addSticker(sticker) {
      if(!sticker || !options.editorState.canvasSize) return false;
      const transform = getTransform();
      const layer = {
        id: options.nextLayerId(),
        position: normalizeMediaEditorPoint(
          [options.editorState.canvasSize[0] / 2, options.editorState.canvasSize[1] / 2],
          options.editorState.canvasSize,
          options.editorState.pixelRatio,
          transform
        ),
        rotation: -transform.rotation,
        scale: 1 / (transform.scale / options.editorState.pixelRatio),
        sticker,
        type: 'sticker'
      };
      return mutate(() => {
        options.mediaState.resizableLayers.push(layer);
        options.editorState.selectedResizableLayer = layer.id;
        pushHistory({
          findBy: {id: layer.id},
          newValue: layer,
          oldValue: HistoryItem.RemoveArrayItem,
          path: ['resizableLayers', options.mediaState.resizableLayers.length - 1]
        });
      });
    },
    selectLayer(id) {
      return mutate(() => {
        const index = options.mediaState.resizableLayers.findIndex(layer => layer.id === id);
        if(index < 0) return;
        const layer = options.mediaState.resizableLayers.splice(index, 1)[0];
        options.mediaState.resizableLayers.push(layer);
        options.editorState.selectedResizableLayer = layer.id;
        if(layer?.textInfo) Object.assign(options.editorState.currentTextLayerInfo, layer.textInfo);
      });
    },
    deselect() {
      return mutate(() => options.editorState.selectedResizableLayer = undefined);
    },
    startLayerMove(id, event) {
      const layer = findLayer(id);
      if(!layer) return false;
      activeLayer = {
        id,
        initial: [...layer.position],
        oldValue: cloneLayer(layer),
        pointer: [event.clientX, event.clientY],
        pointerId: event.pointerId,
        type: 'move'
      };
      event.currentTarget.setPointerCapture?.(event.pointerId);
      return controller.selectLayer(id);
    },
    startLayerResize(id, handle, event, bounds) {
      const layer = findLayer(id);
      if(!layer) return false;
      activeLayer = {
        bounds,
        handle,
        id,
        initial: {rotation: layer.rotation, scale: layer.scale},
        oldValue: cloneLayer(layer),
        pointerId: event.pointerId,
        type: 'resize'
      };
      event.currentTarget.setPointerCapture?.(event.pointerId);
      return controller.selectLayer(id);
    },
    moveLayer(event) {
      if(!activeLayer || activeLayer.pointerId !== event.pointerId) return false;
      const layer = findLayer(activeLayer.id);
      if(!layer) return false;
      if(activeLayer.type === 'move') {
        const initialScreen = processMediaEditorPoint(activeLayer.initial, options.editorState.canvasSize, options.editorState.pixelRatio, getTransform(), false);
        layer.position = normalizeMediaEditorPoint([
          initialScreen[0] + event.clientX - activeLayer.pointer[0],
          initialScreen[1] + event.clientY - activeLayer.pointer[1]
        ], options.editorState.canvasSize, options.editorState.pixelRatio, getTransform());
      } else {
        const bounds = activeLayer.bounds;
        const result = resizeMediaEditorLayer({
          center: [bounds.left + bounds.width / 2, bounds.top + bounds.height / 2],
          handle: activeLayer.handle,
          height: bounds.height,
          pointer: [event.clientX, event.clientY],
          rotation: activeLayer.initial.rotation,
          width: bounds.width
        });
        layer.rotation = result.rotation - options.mediaState.rotation;
        layer.scale = activeLayer.initial.scale * result.scale;
      }
      notify();
      return true;
    },
    endLayer(event) {
      if(!activeLayer || activeLayer.pointerId !== event.pointerId) return false;
      const layer = findLayer(activeLayer.id);
      const oldValue = activeLayer.oldValue;
      activeLayer = undefined;
      event.currentTarget.releasePointerCapture?.(event.pointerId);
      if(layer && hasLayerPlacementChanged(layer, oldValue)) pushLayerHistory(layer, oldValue);
      notify();
      return true;
    },
    deleteLayer(id = options.editorState.selectedResizableLayer) {
      const index = options.mediaState.resizableLayers.findIndex(layer => layer.id === id);
      if(index < 0) return false;
      return mutate(() => {
        const layer = options.mediaState.resizableLayers.splice(index, 1)[0];
        if(layer.type === 'text') layer.textRenderingInfo = undefined;
        options.editorState.selectedResizableLayer = undefined;
        stickerCleanups.get(id)?.();
        stickerCleanups.delete(id);
        delete options.editorState.stickersLayersInfo[id];
        pushHistory({findBy: {id}, newValue: HistoryItem.RemoveArrayItem, oldValue: layer, path: ['resizableLayers', index]});
      });
    },
    duplicateLayer(id = options.editorState.selectedResizableLayer) {
      const layer = findLayer(id);
      if(!layer) return false;
      return mutate(() => {
        const copy = duplicateMediaEditorLayer(layer, options.nextLayerId());
        options.mediaState.resizableLayers.push(copy);
        options.editorState.selectedResizableLayer = copy.id;
        pushHistory({newValue: copy, oldValue: HistoryItem.RemoveArrayItem, path: ['resizableLayers', options.mediaState.resizableLayers.length - 1]});
      });
    },
    flipLayer(id = options.editorState.selectedResizableLayer) {
      const layer = findLayer(id);
      if(!layer) return false;
      const oldValue = cloneLayer(layer);
      return mutate(() => {
        layer.scale *= -1;
        pushLayerHistory(layer, oldValue);
      });
    },
    nudgeSelected(delta) {
      const layer = findLayer(options.editorState.selectedResizableLayer);
      if(!layer) return false;
      const oldValue = cloneLayer(layer);
      return mutate(() => {
        const screen = processMediaEditorPoint(layer.position, options.editorState.canvasSize, options.editorState.pixelRatio, getTransform(), false);
        layer.position = normalizeMediaEditorPoint([screen[0] + delta[0], screen[1] + delta[1]], options.editorState.canvasSize, options.editorState.pixelRatio, getTransform());
        pushLayerHistory(layer, oldValue);
      });
    },
    updateText(id, element) {
      const layer = findLayer(id);
      if(!layer?.textInfo) return false;
      if(!activeText || activeText.id !== id) activeText = {id, oldValue: cloneLayer(layer)};
      layer.textRenderingInfo = createTextLayerRenderingInfo(element, layer.textInfo.alignment);
      return true;
    },
    startTextEdit(id) {
      const layer = findLayer(id);
      if(!layer?.textInfo) return false;
      activeText = {id, oldValue: cloneLayer(layer)};
      return controller.selectLayer(id);
    },
    finishText(id, element) {
      if(!element.innerText.trim()) {
        activeText = undefined;
        return controller.deleteLayer(id);
      }
      const layer = findLayer(id);
      const oldValue = activeText?.id === id ? activeText.oldValue : undefined;
      activeText = undefined;
      if(!layer || !oldValue || JSON.stringify(layer.textRenderingInfo) === JSON.stringify(oldValue.textRenderingInfo)) return false;
      pushLayerHistory(layer, oldValue);
      notify();
      return true;
    },
    getTextStyle: getTextLayerStyle,
    setStickerSource(id, source) {
      if(!findLayer(id)) return false;
      if(source) options.editorState.stickersLayersInfo[id] = {source};
      else delete options.editorState.stickersLayersInfo[id];
      return true;
    },
    bindSticker(id, element) {
      stickerCleanups.get(id)?.();
      const layer = findLayer(id);
      if(!layer || !options.renderSticker) return;
      const cleanup = options.renderSticker(element, layer.sticker);
      if(cleanup) stickerCleanups.set(id, cleanup);
      options.editorState.stickersLayersInfo[id] = {container: element};
    },
    startCrop(handle, event) {
      if(options.editorState.currentTab !== 'crop') return false;
      activeCrop = {
        handle,
        initial: {...snapshot().cropRect},
        mediaState: {
          scale: options.mediaState.scale,
          translation: [...options.mediaState.translation]
        },
        oldValue: getTransformHistoryState(),
        pointer: [event.clientX, event.clientY],
        pointerId: event.pointerId
      };
      options.editorState.isMoving = true;
      event.currentTarget.setPointerCapture?.(event.pointerId);
      return true;
    },
    moveCrop(event) {
      if(!activeCrop || activeCrop.pointerId !== event.pointerId) return false;
      const delta = [event.clientX - activeCrop.pointer[0], event.clientY - activeCrop.pointer[1]];
      const viewport = getMediaEditorCropViewport(options.editorState.canvasSize);
      if(activeCrop.handle[0] === 0 && activeCrop.handle[1] === 0) {
        options.mediaState.translation = [
          activeCrop.mediaState.translation[0] + delta[0],
          activeCrop.mediaState.translation[1] + delta[1]
        ];
      } else cropRect = resizeMediaEditorCrop(activeCrop.initial, activeCrop.handle, delta,
        options.editorState.fixedImageRatioKey ? options.mediaState.currentImageRatio : 0, viewport);
      notify();
      return true;
    },
    endCrop(event) {
      if(!activeCrop || activeCrop.pointerId !== event.pointerId) return false;
      const operation = activeCrop;
      activeCrop = undefined;
      event.currentTarget.releasePointerCapture?.(event.pointerId);
      return mutate(() => {
        if(operation.handle[0] || operation.handle[1]) {
          Object.assign(options.mediaState, commitMediaEditorCropResize({
            handle: operation.handle,
            initialRect: operation.initial,
            mediaState: operation.mediaState,
            rect: cropRect,
            viewport: getMediaEditorCropViewport(options.editorState.canvasSize)
          }));
          cropRect = getMediaEditorCropRect(options.editorState.canvasSize, options.mediaState.currentImageRatio);
        }
        options.editorState.isMoving = false;
        pushTransformHistory(operation.oldValue);
      });
    },
    zoomCrop(delta) {
      if(options.editorState.currentTab !== 'crop' || !options.editorState.mediaSize) return false;
      const oldValue = getTransformHistoryState();
      return mutate(() => {
        const factor = delta < 0 ? 0.9 : 1.1;
        const previousScale = options.mediaState.scale;
        const scale = Math.max(1, Math.min(20, fitMediaEditorTransformToCrop({
          canvasSize: options.editorState.canvasSize,
          currentImageRatio: options.mediaState.currentImageRatio,
          mediaSize: options.editorState.mediaSize,
          rotation: options.mediaState.rotation,
          scale: previousScale * factor,
          translation: options.mediaState.translation
        })));
        options.mediaState.scale = scale;
        options.mediaState.translation = options.mediaState.translation.map(value => value * scale / previousScale);
        pushTransformHistory(oldValue);
      });
    },
    setCropRatio(key) {
      if(!options.editorState.mediaSize || (options.isEditingForAvatar && key !== '1x1')) return false;
      const fixedRatioParts = key?.includes('x') ? key.split('x').map(Number) : undefined;
      const quarter = Math.round(options.mediaState.rotation / Math.PI * 2);
      const reversed = Math.abs(quarter) % 2 === 1;
      const mediaRatio = reversed ? options.editorState.mediaSize[1] / options.editorState.mediaSize[0] :
        options.editorState.mediaSize[0] / options.editorState.mediaSize[1];
      const ratio = fixedRatioParts ? fixedRatioParts[0] / fixedRatioParts[1] : mediaRatio;
      if(options.editorState.fixedImageRatioKey === key && options.mediaState.currentImageRatio === ratio) return false;
      const oldValue = getTransformHistoryState();
      return mutate(() => {
        options.editorState.fixedImageRatioKey = key;
        options.mediaState.currentImageRatio = ratio;
        options.mediaState.rotation = quarter * Math.PI / 2;
        options.mediaState.translation = [0, 0];
        options.mediaState.scale = fitMediaEditorTransformToCrop({
          canvasSize: options.editorState.canvasSize,
          currentImageRatio: ratio,
          mediaSize: options.editorState.mediaSize,
          rotation: options.mediaState.rotation,
          scale: 1,
          translation: options.mediaState.translation
        });
        pushTransformHistory(oldValue);
      });
    },
    rotateQuarter() {
      if(!options.editorState.mediaSize) return false;
      const oldValue = getTransformHistoryState();
      return mutate(() => {
        Object.assign(options.mediaState, rotateMediaEditorQuarter({
          canvasSize: options.editorState.canvasSize,
          fixedImageRatioKey: options.editorState.fixedImageRatioKey,
          mediaSize: options.editorState.mediaSize,
          mediaState: options.mediaState
        }));
        pushTransformHistory(oldValue);
      });
    },
    startRotation() {
      if(options.editorState.currentTab !== 'crop') return false;
      activeRotation = {
        delta: 0,
        rotation: options.mediaState.rotation,
        scale: options.mediaState.scale,
        translation: [...options.mediaState.translation],
        oldValue: getTransformHistoryState()
      };
      options.editorState.isMoving = true;
      return true;
    },
    rotateWheel(delta) {
      if(!activeRotation) controller.startRotation();
      if(!activeRotation || !options.editorState.mediaSize) return false;
      activeRotation.delta += rotationFromMediaEditorWheel(delta, direction);
      return mutate(() => {
        const cosine = Math.cos(activeRotation.delta);
        const sine = Math.sin(activeRotation.delta);
        const rotation = activeRotation.rotation - activeRotation.delta;
        const translation = [
          activeRotation.translation[0] * cosine + activeRotation.translation[1] * sine,
          activeRotation.translation[1] * cosine - activeRotation.translation[0] * sine
        ];
        options.mediaState.rotation = rotation;
        options.mediaState.translation = translation;
        options.mediaState.scale = fitMediaEditorTransformToCrop({
          canvasSize: options.editorState.canvasSize,
          currentImageRatio: options.mediaState.currentImageRatio,
          mediaSize: options.editorState.mediaSize,
          rotation,
          scale: activeRotation.scale,
          translation
        });
      });
    },
    endRotation() {
      if(!activeRotation) return false;
      const oldValue = activeRotation.oldValue;
      activeRotation = undefined;
      options.editorState.isMoving = false;
      options.mediaState.rotation = normalizeMediaEditorRotation(options.mediaState.rotation);
      pushTransformHistory(oldValue);
      notify();
      return true;
    },
    flipImage() {
      const oldValue = getTransformHistoryState();
      return mutate(() => {
        options.mediaState.flip = flipMediaEditorImage(options.mediaState.flip, options.mediaState.rotation);
        pushTransformHistory(oldValue);
      });
    },
    handleKeydown(event) {
      if(event.defaultPrevented || event.target?.isContentEditable) return false;
      const step = event.shiftKey ? 10 : 1;
      const horizontalDirection = direction === 'rtl' ? -1 : 1;
      let handled;
      if(event.key === 'ArrowLeft') handled = controller.nudgeSelected([-step * horizontalDirection, 0]);
      else if(event.key === 'ArrowRight') handled = controller.nudgeSelected([step * horizontalDirection, 0]);
      else if(event.key === 'ArrowUp') handled = controller.nudgeSelected([0, -step]);
      else if(event.key === 'ArrowDown') handled = controller.nudgeSelected([0, step]);
      else if(event.key === 'Delete' || event.key === 'Backspace') handled = controller.deleteLayer();
      else if((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'd') handled = controller.duplicateLayer();
      else handled = false;
      if(handled) event.preventDefault();
      return handled;
    },
    dispose() {
      if(disposed) return;
      disposed = true;
      cancelAnimationFrame(animationFrame);
      activeBrush = activeCrop = activeLayer = activeRotation = activeText = undefined;
      stickerCleanups.forEach((cleanup, id) => {
        cleanup();
        delete options.editorState.stickersLayersInfo[id];
      });
      stickerCleanups.clear();
      cleanups.splice(0).forEach(cleanup => cleanup());
      if(gl) cleanupWebGl(gl);
      if(imageCanvas) imageCanvas.width = imageCanvas.height = 1;
      if(brushCanvas) brushCanvas.width = brushCanvas.height = 1;
      disposePayloadMedia(payload);
      if(options.editorState.imageCanvas === imageCanvas) options.editorState.imageCanvas = undefined;
      if(options.editorState.brushCanvas === brushCanvas) options.editorState.brushCanvas = undefined;
      if(options.editorState.renderingPayload === payload) options.editorState.renderingPayload = undefined;
      listeners.clear();
      options.onDispose?.();
    }
  };

  return controller;
}
