import {readFileSync} from 'node:fs';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {nextTick} from 'vue';
import {mountVueRegion, VueRegionMode} from '@/vue';
import {
  createMediaEditorCanvasController,
  deriveMediaEditorCanvasLayout
} from '@components/mediaEditor/canvas/controller';
import {
  createMediaEditorPlaybackController,
  deriveVideoTrimLimits,
  formatVideoTrimDuration
} from '@components/mediaEditor/canvas/playbackController';
import MediaEditorCanvasSurface from '@/vue/mediaEditor/MediaEditorCanvasSurface.vue';
import MediaEditorVideoTimeline from '@/vue/mediaEditor/MediaEditorVideoTimeline.vue';

const objectURLMocks = vi.hoisted(() => ({
  dispose: vi.fn(),
  pin: vi.fn(() => vi.fn()),
  scopeCreate: vi.fn(() => 'blob:owned')
}));

vi.mock('vue', () => import('vue/dist/vue.runtime-with-vapor.esm-browser.js'));
vi.mock('@helpers/objectUrl', () => ({
  ObjectURLScope: class {
    create(blob) {
      return objectURLMocks.scopeCreate(blob);
    }
    dispose() {
      objectURLMocks.dispose();
    }
  },
  pinObjectURL: objectURLMocks.pin
}));

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const mounted = [];
const labels = {
  actions: 'Layer actions',
  canvas: 'Media canvas',
  crop: 'Crop image',
  delete: 'Delete layer',
  duplicate: 'Duplicate layer',
  flip: 'Flip layer',
  flipImage: 'Flip image',
  image: 'Edited image',
  paint: 'Paint layer',
  playback: {
    cover: 'Cover frame',
    mute: 'Mute',
    pause: 'Pause',
    play: 'Play',
    seek: 'Playback position',
    timeline: 'Video timeline',
    trimEnd: 'Trim end',
    trimStart: 'Trim start',
    unmute: 'Unmute'
  },
  resize: 'Resize and rotate',
  rotate: 'Rotate 90 degrees',
  rotation: 'Fine rotation',
  scene: 'Text and stickers',
  sticker: 'Sticker layer',
  text: 'Text layer'
};

let resizeCallback;

class TestResizeObserver {
  constructor(callback) {
    resizeCallback = callback;
  }
  observe() {}
  disconnect() {}
}

function mount(component, props) {
  const target = document.createElement('div');
  document.body.append(target);
  const handle = mountVueRegion({component, mode: VueRegionMode.PURE_VAPOR, props, target});
  mounted.push({handle, target});
  return target;
}

function createSceneController() {
  const state = {
    activeTool: 'adjustments',
    cropProgress: 0,
    cropRect: {height: 200, left: 60, top: 60, width: 400},
    direction: 'ltr',
    fineRotation: 0,
    isAdjusting: false,
    layers: [],
    previewBrushSize: undefined,
    rotation: 0,
    rotationWheelOffset: 0,
    selectedLayerId: undefined
  };
  return {
    addText: vi.fn(),
    bindBrushCanvas: vi.fn(),
    bindImageCanvas: vi.fn(),
    deleteLayer: vi.fn(),
    deselect: vi.fn(),
    dispose: vi.fn(),
    duplicateLayer: vi.fn(),
    endBrush: vi.fn(),
    endCrop: vi.fn(),
    endRotation: vi.fn(),
    flipImage: vi.fn(),
    flipLayer: vi.fn(),
    getState: () => state,
    handleKeydown: vi.fn(),
    moveBrush: vi.fn(),
    moveCrop: vi.fn(),
    refresh: vi.fn(),
    resizeCanvases: vi.fn(),
    rotateQuarter: vi.fn(),
    rotateWheel: vi.fn(),
    setViewport: vi.fn(),
    startBrush: vi.fn(),
    startCrop: vi.fn(),
    startRotation: vi.fn(),
    startTextEdit: vi.fn(),
    subscribe(listener) {
      listener(state);
      return vi.fn();
    },
    zoomCrop: vi.fn()
  };
}

function pointerEvent(type, options = {}) {
  const event = new MouseEvent(type, {bubbles: true, button: 0, clientX: 50, clientY: 25, ...options});
  Object.defineProperties(event, {
    pointerId: {value: options.pointerId || 1},
    pointerType: {value: options.pointerType || 'mouse'},
    pressure: {value: options.pressure ?? 0.5}
  });
  return event;
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', TestResizeObserver);
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  HTMLVideoElement.prototype.requestVideoFrameCallback = vi.fn(() => 9);
  HTMLVideoElement.prototype.cancelVideoFrameCallback = vi.fn();
});

afterEach(() => {
  mounted.splice(0).forEach(({handle, target}) => {
    handle.unmount();
    target.remove();
  });
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resizeCallback = undefined;
  objectURLMocks.dispose.mockClear();
  objectURLMocks.pin.mockClear();
  objectURLMocks.scopeCreate.mockClear();
});

describe('neutral media editor canvas and playback controllers', () => {
  it('derives responsive layout and constrained timeline values', () => {
    expect(deriveMediaEditorCanvasLayout(800, 600, 'rtl')).toEqual({
      direction: 'rtl',
      height: 600,
      mode: 'phone',
      width: 800
    });
    expect(deriveMediaEditorCanvasLayout(801, 600, 'invalid').mode).toBe('tablet');
    expect(deriveVideoTrimLimits(20, true)).toEqual({maxLength: 0.5, minLength: 0.025});
    expect(formatVideoTrimDuration(0.5, 15)).toBe('00:07.5');
  });

  it('normalizes pointer input, preserves pressure, and handles RTL keyboard nudging', () => {
    const pointers = [];
    const nudges = [];
    const surface = document.createElement('div');
    surface.getBoundingClientRect = () => ({height: 100, left: 0, top: 0, width: 200});
    surface.setPointerCapture = vi.fn();
    surface.releasePointerCapture = vi.fn();
    const controller = createMediaEditorCanvasController({
      direction: 'rtl',
      onSceneNudge: value => nudges.push(value),
      onScenePointer: value => pointers.push(value)
    });
    controller.start({keyboardTarget: surface, surface});

    surface.dispatchEvent(pointerEvent('pointerdown', {clientX: 50, clientY: 25, pointerType: 'touch', pressure: 0.7}));
    surface.dispatchEvent(pointerEvent('pointermove', {clientX: 100, clientY: 50, pointerType: 'touch', pressure: 0.8}));
    surface.dispatchEvent(pointerEvent('pointerup', {clientX: 100, clientY: 50, pointerType: 'touch'}));
    surface.dispatchEvent(new KeyboardEvent('keydown', {bubbles: true, key: 'ArrowLeft'}));

    expect(pointers.map(pointer => pointer.phase)).toEqual(['start', 'move', 'end']);
    expect(pointers[0]).toMatchObject({normalized: [0.25, 0.25], pointerType: 'touch', pressure: 0.7});
    expect(nudges).toEqual([[1, 0]]);
    expect(surface.setPointerCapture).toHaveBeenCalledWith(1);
    expect(controller.getState().dragging).toBe(false);

    controller.dispose();
    surface.dispatchEvent(pointerEvent('pointerdown'));
    expect(pointers).toHaveLength(3);
  });

  it('plays, pauses, seeks, scrubs, clamps avatar trim, and releases media resources', async() => {
    const cancelAnimationFrame = vi.fn();
    const onFrame = vi.fn();
    const requestAnimationFrame = vi.fn(() => 7);
    const unpin = vi.fn();
    const pinObjectURL = vi.fn(() => unpin);
    const objectURLScope = {create: vi.fn(), dispose: vi.fn()};
    const controller = createMediaEditorPlaybackController({
      cancelAnimationFrame,
      duration: 20,
      isVideoAvatarMode: true,
      objectURLScope,
      onFrame,
      onRenderTimeline: vi.fn(({signal}) => signal.addEventListener('abort', onFrame)),
      pinObjectURL,
      requestAnimationFrame
    });
    const video = document.createElement('video');
    const timelineCanvas = document.createElement('canvas');
    Object.defineProperty(video, 'duration', {configurable: true, value: 20});
    controller.bindVideo(video, 'blob:shared');
    controller.bindTimeline(timelineCanvas);

    controller.setCrop(0.2, 1, 'end');
    expect(controller.getState()).toMatchObject({cropEnd: 0.7, cropStart: 0.2});
    controller.setThumbnail(0.6);
    expect(controller.getState().thumbnailPosition).toBe(0.6);
    controller.seek(0.4);
    expect(video.currentTime).toBe(8);
    await controller.play();
    expect(video.play).toHaveBeenCalledOnce();
    expect(requestAnimationFrame).toHaveBeenCalled();
    controller.startScrub('playhead');
    controller.scrub('playhead', 0.6);
    controller.endScrub();
    expect(video.pause).toHaveBeenCalled();
    expect(controller.getState()).toMatchObject({currentTime: 0.6, dragging: undefined, isPlaying: false});

    controller.dispose();
    expect(cancelAnimationFrame).toHaveBeenCalledWith(7);
    expect(video.cancelVideoFrameCallback).toHaveBeenCalledWith(9);
    expect(video.getAttribute('src')).toBeNull();
    expect(video.load).toHaveBeenCalled();
    expect(unpin).toHaveBeenCalledOnce();
    expect(objectURLScope.dispose).toHaveBeenCalledOnce();
    expect(onFrame).toHaveBeenCalledOnce();
    expect(timelineCanvas.width).toBe(1);
    expect(timelineCanvas.height).toBe(1);
  });
});

describe('native Vapor media editor canvas and playback shell', () => {
  it('compiles owned production SFCs as Pug Vapor without framework boundaries', async() => {
    const files = [
      './MediaEditorCanvasSurface.vue',
      './MediaEditorCropScene.vue',
      './MediaEditorRotationWheel.vue',
      './MediaEditorSceneLayer.vue',
      './MediaEditorSceneLayers.vue',
      './MediaEditorVideoTimeline.vue'
    ];
    const modules = await Promise.all(files.map(path => import(new URL(path, import.meta.url).href)));
    modules.forEach(module => expect(module.default).toBeTruthy());
    files.forEach(file => {
      const source = read(file);
      expect(source).toContain('<script setup vapor>');
      expect(source).toContain('<template lang="pug">');
      expect(source).not.toMatch(/solid-js|createApp|createVaporApp|vaporInteropPlugin|mountVue|\.jsx|\b(?:h|render)\s*\(/);
      expect(source).not.toMatch(/\b(?:bridge|vdom)\b/i);
    });

    const neutralSource = [
      read('../../components/mediaEditor/canvas/controller.js'),
      read('../../components/mediaEditor/canvas/playbackController.js'),
      read('../../components/mediaEditor/canvas/sceneController.js'),
      read('../../components/mediaEditor/canvas/sceneGeometry.js')
    ].join('\n');
    expect(neutralSource).not.toMatch(/solid-js|from ['"]vue|createApp|createVaporApp|vaporInteropPlugin|mountVue|\.jsx/);
    expect(neutralSource).not.toMatch(/\b(?:bridge|vdom)\b/i);
  });

  it('mounts an accessible responsive RTL canvas and deterministically unmounts it', async() => {
    let bounds = {height: 500, left: 0, top: 0, width: 800};
    const onResize = vi.fn();
    const controller = createMediaEditorCanvasController({direction: 'rtl', onResize, pixelRatio: 2});
    const dispose = vi.spyOn(controller, 'dispose');
    const sceneController = createSceneController();
    const target = mount(MediaEditorCanvasSurface, {controller, labels, sceneController, stickerManager: {}});
    const surface = target.querySelector('[role="application"]');
    surface.getBoundingClientRect = () => bounds;
    resizeCallback();
    await nextTick();

    expect(surface.getAttribute('aria-label')).toBe('Media canvas');
    expect(surface.getAttribute('dir')).toBe('rtl');
    expect(surface.dataset.layout).toBe('phone');
    expect(target.querySelector('[aria-label="Edited image"]').width).toBe(1600);
    expect(target.querySelector('[data-layer="scene"]')).not.toBeNull();
    expect(target.querySelector('[data-layer="crop"]').getAttribute('aria-hidden')).toBe('true');
    surface.dispatchEvent(new KeyboardEvent('keydown', {bubbles: true, key: 'ArrowLeft'}));
    expect(sceneController.handleKeydown).toHaveBeenCalledOnce();

    bounds = {...bounds, width: 801};
    resizeCallback();
    await nextTick();
    expect(surface.dataset.layout).toBe('tablet');
    expect(onResize).toHaveBeenLastCalledWith({height: 500, pixelRatio: 2, width: 801});
    expect(sceneController.setViewport).toHaveBeenLastCalledWith(expect.objectContaining({canvasSize: [801, 500], direction: 'rtl'}));

    const mountedSurface = mounted.pop();
    mountedSurface.handle.unmount();
    mountedSurface.target.remove();
    expect(dispose).toHaveBeenCalledOnce();
    expect(sceneController.dispose).toHaveBeenCalledOnce();
  });

  it('renders playback controls and supports button, keyboard, seek, and trim input', async() => {
    const controller = createMediaEditorPlaybackController({duration: 20, source: 'blob:shared'});
    const dispose = vi.spyOn(controller, 'dispose');
    const target = mount(MediaEditorVideoTimeline, {controller, labels: labels.playback, source: 'blob:shared'});
    const video = target.querySelector('video');
    Object.defineProperty(video, 'duration', {configurable: true, value: 20});
    video.dispatchEvent(new Event('durationchange'));
    await nextTick();

    expect(target.querySelector('[role="group"]').getAttribute('aria-label')).toBe('Video timeline');
    expect(target.querySelectorAll('input[type="range"]')).toHaveLength(3);
    const play = target.querySelector('[aria-label="Play"]');
    play.click();
    await nextTick();
    expect(video.play).toHaveBeenCalledOnce();
    expect(target.querySelector('[aria-label="Pause"]')).not.toBeNull();

    document.dispatchEvent(new KeyboardEvent('keydown', {bubbles: true, code: 'Space', key: ' '}));
    await nextTick();
    expect(video.pause).toHaveBeenCalled();

    const seek = target.querySelector('[aria-label="Playback position"]');
    Object.defineProperty(seek, 'valueAsNumber', {configurable: true, value: 0.4});
    seek.dispatchEvent(new Event('input', {bubbles: true}));
    expect(video.currentTime).toBe(8);

    const trimStart = target.querySelector('[aria-label="Trim start"]');
    Object.defineProperty(trimStart, 'valueAsNumber', {configurable: true, value: 0.2});
    trimStart.dispatchEvent(new Event('input', {bubbles: true}));
    expect(controller.getState().cropStart).toBe(0.2);

    const mountedTimeline = mounted.pop();
    mountedTimeline.handle.unmount();
    mountedTimeline.target.remove();
    expect(dispose).toHaveBeenCalledOnce();
    expect(objectURLMocks.dispose).toHaveBeenCalledOnce();
    const playCalls = video.play.mock.calls.length;
    document.dispatchEvent(new KeyboardEvent('keydown', {bubbles: true, code: 'Space', key: ' '}));
    expect(video.play).toHaveBeenCalledTimes(playCalls);
  });
});
