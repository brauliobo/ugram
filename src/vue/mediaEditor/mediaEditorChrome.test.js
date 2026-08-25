import {readFileSync} from 'node:fs';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {nextTick} from 'vue';
import {mountVueRegion, VueRegionMode} from '@/vue';
import {createMediaEditorController} from '@components/mediaEditor/controller';
import MediaEditorChrome from '@/vue/mediaEditor/MediaEditorChrome.vue';
import MediaEditorLargeButton from '@/vue/mediaEditor/MediaEditorLargeButton.vue';
import MediaEditorRangeInput from '@/vue/mediaEditor/MediaEditorRangeInput.vue';
import MediaEditorStepInput from '@/vue/mediaEditor/MediaEditorStepInput.vue';

vi.mock('vue', () => import('vue/dist/vue.runtime-with-vapor.esm-browser.js'));
vi.mock('@helpers/objectUrl', () => ({
  ObjectURLScope: class {create() { return 'blob:owned'; } dispose() {}},
  pinObjectURL: () => () => {}
}));
vi.mock('@components/vueTabs/stickerMediaController', () => ({
  createStickerMediaController: () => ({
    dispose: vi.fn(),
    getSnapshot: () => ({status: 'empty'}),
    loadDocument: vi.fn(),
    loadSet: vi.fn(),
    mediaFailed: vi.fn(),
    mountLottie: vi.fn(),
    subscribe: () => vi.fn()
  })
}));

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const labels = {
  cancel: 'Cancel',
  done: 'Done',
  redo: 'Redo',
  title: 'Edit',
  undo: 'Undo',
  tabs: {
    adjustments: 'Adjustments',
    brush: 'Draw',
    crop: 'Crop',
    label: 'Editing tools',
    stickers: 'Stickers',
    text: 'Text'
  },
  tools: {
    adjustments: {
      brightness: 'Brightness', contrast: 'Contrast', enhance: 'Enhance', fade: 'Fade', grain: 'Grain',
      highlights: 'Highlights', quality: 'Quality', saturation: 'Saturation', shadows: 'Shadows',
      sharpen: 'Sharpen', vignette: 'Vignette', warmth: 'Warmth'
    },
    brush: {
      brushes: {arrow: 'Arrow', blur: 'Blur', brush: 'Marker', eraser: 'Eraser', neon: 'Neon', pen: 'Pen'},
      color: 'Brush color', size: 'Brush size', tool: 'Tool'
    },
    crop: {
      aspectRatio: 'Aspect ratio', flip: 'Flip image', rotate: 'Rotate image', transform: 'Transform',
      ratios: {
        '1x1': 'Square', '2x3': '2:3', '3x2': '3:2', '3x4': '3:4', '4x3': '4:3', '4x5': '4:5',
        '5x4': '5:4', '5x7': '5:7', '7x5': '7:5', '9x16': '9:16', '16x9': '16:9',
        free: 'Free', original: 'Original'
      }
    },
    stickers: {add: 'Add sticker', error: 'Could not load', loading: 'Loading stickers', recent: 'Recent', search: 'Search stickers', set: 'Sticker set', sets: 'Sticker sets'},
    text: {
      add: 'Add text', alignment: 'Alignment', alignments: {center: 'Center', left: 'Left', right: 'Right'},
      color: 'Text color', font: 'Font', fonts: {bubbles: 'Bubbles', chewy: 'Chewy', courier: 'Courier', fugaz: 'Fugaz', playwrite: 'Playwrite', roboto: 'Roboto', sedan: 'Sedan', suez: 'Suez'},
      size: 'Text size', style: 'Style', styles: {background: 'Background', normal: 'Normal', outline: 'Outline'}
    }
  }
};
const mounted = [];
const originalWindowWidth = window.innerWidth;

function mount(component, props) {
  const target = document.createElement('div');
  document.body.append(target);
  const handle = mountVueRegion({component, mode: VueRegionMode.PURE_VAPOR, props, target});
  mounted.push({handle, target});
  return target;
}

function createController(options = {}) {
  const mediaState = {history: [], redoHistory: [], rotation: 0};
  const editorState = {currentTab: 'adjustments', selectedResizableLayer: undefined};
  return createMediaEditorController({
    canFinish: true,
    direction: 'ltr',
    editorState,
    mediaState,
    onCancel: vi.fn(),
    onDone: vi.fn(async() => {}),
    viewportWidth: 1200,
    ...options
  });
}

function createToolsController() {
  const sticker = {id: 1};
  const stickerCleanup = vi.fn();
  const stickers = {
    add: vi.fn(),
    bindSticker: vi.fn(() => stickerCleanup),
    bindThumb: vi.fn(() => vi.fn()),
    dispose: vi.fn(),
    loadSet: vi.fn(),
    search: vi.fn(),
    selectSet: vi.fn(),
    start: vi.fn()
  };
  const state = {
    adjustments: {brightness: 0, contrast: 0, enhance: 0, fade: 0, grain: 0, highlights: 0, saturation: 0, shadows: 0, sharpen: 0, vignette: 0, warmth: 0},
    brush: {brush: 'pen', color: '#fe4438', size: 18},
    brushes: [{brush: 'pen', color: '#fe4438'}, {brush: 'eraser'}],
    canShowQuality: true,
    cropRatio: undefined,
    cropRatios: [{key: undefined}, {key: 'original'}, {key: '1x1'}],
    fonts: [{font: 'roboto', fontFamily: 'Roboto', fontWeight: 500}],
    hasBrushColor: true,
    qualitySteps: [{label: '720p', value: 720}, {label: '1080p', value: 1080}],
    stickers: {activeSet: 'recent', filtered: undefined, loading: false, recent: [sticker], sections: [], sets: []},
    swatches: ['#ffffff', '#fe4438'],
    text: {alignment: 'left', color: '#ffffff', font: 'roboto', size: 40, style: 'outline'},
    videoQuality: 720
  };
  return {
    addText: vi.fn(), commitAdjustment: vi.fn(), dispose: vi.fn(), finishBrushSize: vi.fn(), flipImage: vi.fn(),
    getState: () => state, previewAdjustment: vi.fn(), rotateQuarter: vi.fn(), setBrushColor: vi.fn(),
    setBrushSize: vi.fn(), setBrushType: vi.fn(), setCropRatio: vi.fn(), setTextAlignment: vi.fn(),
    setTextColor: vi.fn(), setTextFont: vi.fn(), setTextSize: vi.fn(), setTextStyle: vi.fn(),
    setVideoQuality: vi.fn(), start: vi.fn(), stickers,
    stickerCleanup,
    subscribe(listener) {
      listener(state);
      return vi.fn();
    }
  };
}

afterEach(() => {
  mounted.splice(0).forEach(({handle, target}) => {
    handle.unmount();
    target.remove();
  });
  Object.defineProperty(window, 'innerWidth', {configurable: true, value: originalWindowWidth, writable: true});
  vi.restoreAllMocks();
});

describe('native Vapor media editor chrome', () => {
  it('compiles every owned component as a pure Vapor Pug SFC', async() => {
    const files = [
      './MediaEditorChrome.vue',
      './MediaEditorAdjustmentsTab.vue',
      './MediaEditorBrushIcon.vue',
      './MediaEditorBrushTab.vue',
      './MediaEditorColorPicker.vue',
      './MediaEditorCropRatioIcon.vue',
      './MediaEditorCropTab.vue',
      './MediaEditorFinishButton.vue',
      './MediaEditorLargeButton.vue',
      './MediaEditorRoot.vue',
      './MediaEditorRangeInput.vue',
      './MediaEditorStepInput.vue',
      './MediaEditorStickerItem.vue',
      './MediaEditorStickerMedia.vue',
      './MediaEditorStickerThumb.vue',
      './MediaEditorStickersTab.vue',
      './MediaEditorTabContent.vue',
      './MediaEditorTabs.vue',
      './MediaEditorTextTab.vue',
      './MediaEditorToolbar.vue',
      './MediaEditorTopbar.vue'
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
  });

  it('renders cancel/done/history state and an accessible tab shell', async() => {
    const onCancel = vi.fn();
    const onDone = vi.fn(async() => {});
    const controller = createController({onCancel, onDone});
    const toolsController = createToolsController();
    const target = mount(MediaEditorChrome, {controller, labels, stickerManager: {}, toolsController});
    await nextTick();

    expect(target.querySelector('.media-editor__chrome').dataset.layout).toBe(window.innerWidth <= 800 ? 'phone' : 'tablet');
    expect(target.querySelector('[aria-label="Undo"]').disabled).toBe(true);
    expect(target.querySelector('[aria-label="Redo"]').disabled).toBe(true);
    expect(target.querySelector('[role="tablist"]').getAttribute('aria-label')).toBe('Editing tools');
    expect(target.querySelectorAll('[role="tab"]')).toHaveLength(5);
    expect(target.querySelector('[aria-label="Adjustments"]').getAttribute('aria-selected')).toBe('true');
    expect(target.querySelector('[aria-label="Brightness"]')).not.toBeNull();

    target.querySelector('[aria-label="Crop"]').click();
    await nextTick();
    expect(target.querySelector('[aria-label="Crop"]').getAttribute('aria-selected')).toBe('true');
    expect(target.querySelector('[role="tabpanel"]').id).toBe('media-editor-panel-crop');

    target.querySelector('[aria-label="Crop"]').dispatchEvent(new KeyboardEvent('keydown', {bubbles: true, key: 'ArrowRight'}));
    await nextTick();
    expect(target.querySelector('[aria-label="Text"]')).toBe(document.activeElement);

    target.querySelector('[aria-label="Crop"]').click();
    await nextTick();
    target.querySelector('[aria-label="Square"]').click();
    expect(toolsController.setCropRatio).toHaveBeenCalledWith('1x1');
    target.querySelector('[aria-label="Text"]').click();
    await nextTick();
    target.querySelector('[aria-label="Add text"]').click();
    expect(toolsController.addText).toHaveBeenCalledOnce();
    target.querySelector('[aria-label="Draw"]').click();
    await nextTick();
    target.querySelector('[aria-label="Eraser"]').click();
    expect(toolsController.setBrushType).toHaveBeenCalledWith('eraser');
    target.querySelector('[aria-label="Stickers"]').click();
    await nextTick();
    target.querySelector('[aria-label="Add sticker"]').click();
    expect(toolsController.stickers.add).toHaveBeenCalledWith(expect.objectContaining({id: 1}));
    target.querySelector('[aria-label="Adjustments"]').click();
    await nextTick();
    expect(target.querySelector('[aria-label="Brightness"]')).not.toBeNull();

    target.querySelector('[aria-label="Cancel"]').click();
    target.querySelector('[aria-label="Done"]').click();
    await nextTick();
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('reflects RTL and responsive controller states', async() => {
    Object.defineProperty(window, 'innerWidth', {configurable: true, value: 800, writable: true});
    const controller = createController({direction: 'rtl'});
    const target = mount(MediaEditorChrome, {
      controller,
      labels,
      stickerManager: {},
      toolsController: createToolsController()
    });
    await nextTick();

    const chrome = target.querySelector('.media-editor__chrome');
    expect(chrome.getAttribute('dir')).toBe('rtl');
    expect(chrome.dataset.layout).toBe('phone');
    expect(chrome.dataset.toolbarPlacement).toBe('drawer');
    expect(target.querySelector('.media-editor__finish-button')).toBeNull();

    window.innerWidth = 801;
    window.dispatchEvent(new Event('resize'));
    await nextTick();
    expect(chrome.dataset.layout).toBe('tablet');
    expect(chrome.dataset.toolbarPlacement).toBe('side');
    expect(target.querySelector('.media-editor__finish-button')).not.toBeNull();
  });

  it('emits native range, step, and large-control actions', async() => {
    const rangeUpdate = vi.fn();
    const rangeTarget = mount(MediaEditorRangeInput, {
      color: '#111111',
      label: 'Brightness',
      max: 100,
      min: -100,
      modelValue: 0,
      'onUpdate:modelValue': rangeUpdate
    });
    const range = rangeTarget.querySelector('input');
    expect(rangeTarget.querySelector('.media-editor__range-input--bright-shadow')).not.toBeNull();
    Object.defineProperty(range, 'valueAsNumber', {configurable: true, value: 42});
    range.dispatchEvent(new Event('input', {bubbles: true}));
    expect(rangeUpdate).toHaveBeenCalledWith(42);

    const stepUpdate = vi.fn();
    const stepTarget = mount(MediaEditorStepInput, {
      label: 'Quality',
      modelValue: 480,
      steps: [{label: 'Low', value: 240}, {label: 'High', value: 480}],
      'onUpdate:modelValue': stepUpdate
    });
    const step = stepTarget.querySelector('input');
    Object.defineProperty(step, 'valueAsNumber', {configurable: true, value: 0});
    step.dispatchEvent(new Event('input', {bubbles: true}));
    expect(stepUpdate).toHaveBeenCalledWith(240);

    const onClick = vi.fn();
    const buttonTarget = mount(MediaEditorLargeButton, {
      active: true,
      label: 'Flip',
      onClick
    });
    const button = buttonTarget.querySelector('button');
    expect(button.getAttribute('aria-label')).toBe('Flip');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    button.click();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('cuts production ownership over to the pure Vapor root', () => {
    const boundary = read('../../components/mediaEditor/index.js');
    const productionRoot = read('./MediaEditorRoot.vue');
    const controller = read('../../components/mediaEditor/controller.js');

    expect(boundary).toContain('mountVueRegion');
    expect(boundary).toContain('mode: VueRegionMode.PURE_VAPOR');
    expect(productionRoot).toContain('<script setup vapor>');
    expect(`${boundary}\n${productionRoot}`).not.toMatch(/solid-js|@helpers\/solid|\.jsx|\bmountVue\b|createApp|createVaporApp/);
    expect(controller).not.toMatch(/solid-js|from ['"]vue|window\.|document\.|createApp|createVaporApp|mountVue/);
  });
});
