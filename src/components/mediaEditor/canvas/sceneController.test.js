import {describe, expect, it, vi} from 'vitest';
import {mediaEditorAdjustmentConfig} from '@components/mediaEditor/adjustmentConfig';
import {createMediaEditorSceneController} from '@components/mediaEditor/canvas/sceneController';
import {
  commitMediaEditorCropResize,
  deriveMediaEditorFinalTransform,
  duplicateMediaEditorLayer,
  flipMediaEditorImage,
  getMediaEditorCropViewport,
  normalizeMediaEditorPoint,
  processMediaEditorPoint,
  resizeMediaEditorCrop,
  rotationFromMediaEditorWheel
} from '@components/mediaEditor/canvas/sceneGeometry';
import {pushMediaStateHistory} from '@components/mediaEditor/history';

vi.mock('@components/mediaEditor/utils', () => {
  const snapToViewport = (ratio, viewportWidth, viewportHeight) => {
    if(viewportWidth / ratio > viewportHeight) viewportWidth = viewportHeight * ratio;
    else viewportHeight = viewportWidth / ratio;
    return [viewportWidth, viewportHeight];
  };
  return {
    cleanupWebGl: vi.fn(),
    distance: (first, second) => Math.hypot(first[0] - second[0], first[1] - second[1]),
    fontInfoMap: {roboto: {fontFamily: 'Roboto', fontWeight: 500}},
    getContrastColor: () => '#000000',
    getSnappedViewportsScale(ratio, width1, height1, width2, height2) {
      const first = snapToViewport(ratio, width1, height1);
      const second = snapToViewport(ratio, width2, height2);
      return Math.max(first[0] / second[0], first[1] / second[1]);
    },
    snapToAvailableQuality: height => height,
    snapToViewport
  };
});
vi.mock('@components/mediaEditor/canvas/brushPainter', () => ({default: class {}}));
vi.mock('@components/mediaEditor/webgl/draw', () => ({draw: vi.fn()}));
vi.mock('@components/mediaEditor/webgl/initWebGL', () => ({initWebGL: vi.fn()}));
vi.mock('@helpers/middleware', () => ({getMiddleware: () => ({destroy: vi.fn()})}));

function createFixture(direction = 'ltr') {
  const editorState = {
    canvasSize: [800, 600],
    currentBrush: {brush: 'pen', color: '#ffffff', size: 12},
    currentTab: 'brush',
    currentTextLayerInfo: {alignment: 'left', color: '#ffffff', font: 'roboto', size: 40, style: 'normal'},
    finalTransform: {flip: [1, 1], rotation: 0, scale: 1, translation: [0, 0]},
    fixedImageRatioKey: undefined,
    isAdjusting: false,
    isMoving: false,
    mediaRatio: 2,
    mediaSize: [400, 200],
    pixelRatio: 2,
    previewBrushSize: undefined,
    selectedResizableLayer: undefined,
    stickersLayersInfo: {}
  };
  const mediaState = {
    adjustments: Object.fromEntries(mediaEditorAdjustmentConfig.map(({key}) => [key, 0])),
    brushDrawnLines: [],
    currentImageRatio: 2,
    currentVideoTime: 0,
    flip: [1, 1],
    history: [],
    redoHistory: [],
    resizableLayers: [],
    rotation: 0,
    scale: 1,
    translation: [0, 0],
    videoQuality: 720
  };
  const painter = {
    animateArrowBrush: vi.fn(),
    clear: vi.fn(),
    drawLine: vi.fn(),
    previewLine: vi.fn(),
    saveLastLine: vi.fn(),
    updateBlurredImage: vi.fn()
  };
  let nextLayerId = 0;
  const onDispose = vi.fn();
  const controller = createMediaEditorSceneController({
    actions: {pushToHistory: item => pushMediaStateHistory(mediaState, item)},
    createBrushPainter: () => painter,
    direction,
    editorState,
    mediaSrc: 'blob:media',
    mediaState,
    mediaType: 'image',
    nextLayerId: () => ++nextLayerId,
    onDispose
  });
  return {controller, editorState, mediaState, onDispose, painter};
}

function pointer(currentTarget, options = {}) {
  return {
    clientX: options.clientX ?? 100,
    clientY: options.clientY ?? 100,
    currentTarget,
    pointerId: options.pointerId ?? 1
  };
}

describe('media editor scene geometry', () => {
  it('round-trips transformed points and preserves cropped transform continuity', () => {
    const transform = {rotation: Math.PI / 6, scale: 2.5, translation: [30, -20]};
    const canvasSize = [800, 600];
    const pixelRatio = 2;
    const point = [260, 180];
    const normalized = normalizeMediaEditorPoint(point, canvasSize, pixelRatio, transform);
    const processed = processMediaEditorPoint(normalized, canvasSize, pixelRatio, transform);

    expect(processed[0] / pixelRatio).toBeCloseTo(point[0]);
    expect(processed[1] / pixelRatio).toBeCloseTo(point[1]);

    const outsideCrop = deriveMediaEditorFinalTransform({
      canvasSize,
      cropProgress: 0,
      mediaSize: [1600, 900],
      mediaState: {currentImageRatio: 1, flip: [1, 1], rotation: 0, scale: 1.4, translation: [25, -10]},
      pixelRatio
    });
    const insideCrop = deriveMediaEditorFinalTransform({
      canvasSize,
      cropProgress: 1,
      mediaSize: [1600, 900],
      mediaState: {currentImageRatio: 1, flip: [1, 1], rotation: 0, scale: 1.4, translation: [25, -10]},
      pixelRatio
    });
    expect(outsideCrop.scale).toBeGreaterThan(0);
    expect(insideCrop.scale).not.toBe(outsideCrop.scale);
    expect(insideCrop.translation[1]).not.toBe(outsideCrop.translation[1]);
  });

  it('constrains crop resizing, commits crop scale, and follows RTL rotation and flip axes', () => {
    const viewport = getMediaEditorCropViewport([800, 600]);
    const initialRect = {height: 300, left: 200, top: 90, width: 300};
    const rect = resizeMediaEditorCrop(initialRect, [-1, -1], [-500, -500], 1, viewport);
    expect(rect).toEqual({height: 420, left: 80, top: 60, width: 420});

    expect(commitMediaEditorCropResize({
      handle: [1, 1],
      initialRect,
      mediaState: {scale: 1, translation: [10, 20]},
      rect: {height: 200, left: 200, top: 90, width: 400},
      viewport
    })).toEqual({currentImageRatio: 2, scale: 1.7, translation: [-68, 119]});
    expect(rotationFromMediaEditorWheel(42, 'rtl')).toBeCloseTo(-Math.PI / 12);
    expect(flipMediaEditorImage([1, 1], Math.PI / 2)).toEqual([1, -1]);

    const duplicate = duplicateMediaEditorLayer({id: 1, position: [4, 8], scale: 1}, 2);
    expect(duplicate).toMatchObject({id: 2, position: [20, 24], scale: 1});
  });
});

describe('neutral media editor scene controller', () => {
  it('owns brush input and records one undoable line', async() => {
    const {controller, mediaState, painter} = createFixture();
    const canvas = document.createElement('canvas');
    canvas.getBoundingClientRect = () => ({left: 0, top: 0});
    canvas.setPointerCapture = vi.fn();
    canvas.releasePointerCapture = vi.fn();
    controller.bindBrushCanvas(canvas);

    expect(controller.startBrush(pointer(canvas, {clientX: 100, clientY: 80}))).toBe(true);
    expect(controller.moveBrush(pointer(canvas, {clientX: 140, clientY: 110}))).toBe(true);
    expect(await controller.endBrush(pointer(canvas, {clientX: 140, clientY: 110}))).toBe(true);

    expect(mediaState.brushDrawnLines).toHaveLength(1);
    expect(mediaState.history).toHaveLength(1);
    expect(mediaState.history[0].path).toEqual(['brushDrawnLines', 0]);
    expect(painter.previewLine).toHaveBeenCalled();
    expect(canvas.releasePointerCapture).toHaveBeenCalledWith(1);
  });

  it('owns text and sticker layer selection, movement, resize, history, and RTL keyboard actions', () => {
    const {controller, editorState, mediaState} = createFixture('rtl');
    editorState.currentTab = 'text';
    expect(controller.addText([400, 300])).toBe(true);
    const text = mediaState.resizableLayers[0];
    expect(text).toMatchObject({id: 1, type: 'text'});

    const editable = document.createElement('div');
    const line = document.createElement('div');
    line.innerText = 'Hello';
    editable.append(line);
    document.body.append(editable);
    Object.defineProperty(editable, 'innerText', {configurable: true, value: 'Hello'});
    expect(controller.startTextEdit(text.id)).toBe(true);
    expect(controller.updateText(text.id, editable)).toBe(true);
    expect(controller.finishText(text.id, editable)).toBe(true);
    expect(mediaState.history.at(-1).findBy).toEqual({id: text.id});
    editable.remove();

    const target = {releasePointerCapture: vi.fn(), setPointerCapture: vi.fn()};
    controller.startLayerMove(text.id, pointer(target, {clientX: 100, clientY: 100}));
    controller.moveLayer(pointer(target, {clientX: 130, clientY: 120}));
    controller.endLayer(pointer(target, {clientX: 130, clientY: 120}));
    expect(mediaState.history.at(-1).findBy).toEqual({id: text.id});

    const beforeNudge = [...text.position];
    const preventDefault = vi.fn();
    expect(controller.handleKeydown({key: 'ArrowLeft', preventDefault, shiftKey: true})).toBe(true);
    expect(text.position[0]).not.toBe(beforeNudge[0]);
    expect(preventDefault).toHaveBeenCalled();

    expect(controller.duplicateLayer()).toBe(true);
    expect(mediaState.resizableLayers).toHaveLength(2);
    expect(controller.flipLayer()).toBe(true);
    expect(mediaState.resizableLayers.at(-1).scale).toBeLessThan(0);
    expect(controller.deleteLayer()).toBe(true);
    expect(mediaState.resizableLayers).toHaveLength(1);
  });

  it('owns crop, rotation, image flip, viewport synchronization, and deterministic disposal', () => {
    const {controller, editorState, mediaState, onDispose} = createFixture();
    const target = {releasePointerCapture: vi.fn(), setPointerCapture: vi.fn()};
    editorState.currentTab = 'crop';

    controller.startCrop([1, 1], pointer(target, {clientX: 300, clientY: 250}));
    controller.moveCrop(pointer(target, {clientX: 340, clientY: 280}));
    controller.endCrop(pointer(target, {clientX: 340, clientY: 280}));
    expect(mediaState.currentImageRatio).not.toBe(2);
    expect(editorState.isMoving).toBe(false);
    expect(mediaState.history.at(-1).type).toBe('batch');

    controller.startRotation();
    expect(controller.rotateWheel(42)).toBe(true);
    expect(mediaState.rotation).toBeCloseTo(-Math.PI / 12);
    expect(controller.endRotation()).toBe(true);
    expect(mediaState.history.at(-1).type).toBe('batch');
    controller.flipImage();
    expect(mediaState.flip).toEqual([-1, 1]);
    expect(mediaState.history.at(-1).path).toEqual(['flip']);

    expect(controller.setCropRatio('1x1')).toBe(true);
    expect(editorState.fixedImageRatioKey).toBe('1x1');
    expect(mediaState.currentImageRatio).toBe(1);

    controller.setViewport({activeTool: 'text', canvasSize: [640, 480], direction: 'rtl', pixelRatio: 1});
    expect(controller.getState()).toMatchObject({activeTool: 'text', direction: 'rtl', pixelRatio: 1});
    expect(editorState.canvasSize).toEqual([640, 480]);

    const unsubscribe = controller.subscribe(vi.fn());
    controller.dispose();
    controller.dispose();
    unsubscribe();
    expect(onDispose).toHaveBeenCalledOnce();
    expect(controller.addText([10, 10])).toBe(false);
  });
});
