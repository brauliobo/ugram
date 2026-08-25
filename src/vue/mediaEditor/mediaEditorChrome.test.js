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
      './MediaEditorFinishButton.vue',
      './MediaEditorLargeButton.vue',
      './MediaEditorRangeInput.vue',
      './MediaEditorStepInput.vue',
      './MediaEditorTabs.vue',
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
    const target = mount(MediaEditorChrome, {controller, labels});
    await nextTick();

    expect(target.querySelector('.media-editor__chrome').dataset.layout).toBe(window.innerWidth <= 800 ? 'phone' : 'tablet');
    expect(target.querySelector('[aria-label="Undo"]').disabled).toBe(true);
    expect(target.querySelector('[aria-label="Redo"]').disabled).toBe(true);
    expect(target.querySelector('[role="tablist"]').getAttribute('aria-label')).toBe('Editing tools');
    expect(target.querySelectorAll('[role="tab"]')).toHaveLength(5);
    expect(target.querySelector('[aria-label="Adjustments"]').getAttribute('aria-selected')).toBe('true');

    target.querySelector('[aria-label="Crop"]').click();
    await nextTick();
    expect(target.querySelector('[aria-label="Crop"]').getAttribute('aria-selected')).toBe('true');
    expect(target.querySelector('[role="tabpanel"]').id).toBe('media-editor-panel-crop');

    target.querySelector('[aria-label="Crop"]').dispatchEvent(new KeyboardEvent('keydown', {bubbles: true, key: 'ArrowRight'}));
    await nextTick();
    expect(target.querySelector('[aria-label="Text"]')).toBe(document.activeElement);

    target.querySelector('[aria-label="Cancel"]').click();
    target.querySelector('[aria-label="Done"]').click();
    await nextTick();
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('reflects RTL and responsive controller states', async() => {
    Object.defineProperty(window, 'innerWidth', {configurable: true, value: 800, writable: true});
    const controller = createController({direction: 'rtl'});
    const target = mount(MediaEditorChrome, {controller, labels});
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

  it('keeps production ownership on Solid until native descendants are ready', () => {
    const productionRoot = read('../../components/mediaEditor/mediaEditor.jsx');
    const controller = read('../../components/mediaEditor/controller.js');

    expect(productionRoot).toContain("import Toolbar from '@components/mediaEditor/toolbar'");
    expect(productionRoot).not.toMatch(/@\/vue\/mediaEditor|mountVue/);
    expect(controller).not.toMatch(/solid-js|from ['"]vue|window\.|document\.|createApp|createVaporApp|mountVue/);
  });
});
