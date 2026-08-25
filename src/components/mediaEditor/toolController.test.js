import {describe, expect, it, vi} from 'vitest';
import {createMediaEditorPersistenceController} from './persistenceController';
import {createMediaEditorStickerController} from './stickerController';
import {createMediaEditorSessionController} from './sessionController';
import {createMediaEditorToolController} from './toolController';
import {pushMediaStateHistory} from './history';

vi.mock('@components/mediaEditor/canvas/sceneController', () => ({createMediaEditorSceneController: vi.fn()}));

function fixture(overrides = {}) {
  const mediaState = {
    adjustments: {brightness: 0, contrast: 0, enhance: 0, fade: 0, grain: 0, highlights: 0,
      saturation: 0, shadows: 0, sharpen: 0, vignette: 0, warmth: 0},
    history: [],
    redoHistory: [],
    resizableLayers: [],
    videoQuality: 720
  };
  const editorState = {
    canvasSize: [800, 600],
    currentBrush: {brush: 'pen', color: '#fe4438', size: 18},
    currentTextLayerInfo: {alignment: 'left', color: '#ffffff', font: 'roboto', size: 40, style: 'outline'},
    fixedImageRatioKey: undefined,
    isAdjusting: false,
    mediaSize: [1920, 1080],
    previewBrushSize: undefined,
    selectedResizableLayer: undefined
  };
  const values = new Map();
  const writes = [];
  const persistence = createMediaEditorPersistenceController({
    read: key => values.get((key instanceof Array ? key : [key]).join('.')),
    write: (key, value) => writes.push([(key instanceof Array ? key : [key]).join('.'), value])
  });
  const sceneController = {
    addText: vi.fn(() => true),
    flipImage: vi.fn(() => true),
    refresh: vi.fn(),
    rotateQuarter: vi.fn(() => true),
    setCropRatio: vi.fn(() => true)
  };
  const controller = createMediaEditorToolController({
    actions: {pushToHistory: item => pushMediaStateHistory(mediaState, item)},
    editorState,
    mediaState,
    mediaType: 'video',
    persistence,
    sceneController,
    ...overrides
  });
  return {controller, editorState, mediaState, persistence, sceneController, values, writes};
}

describe('neutral media editor tool and persistence controllers', () => {
  it('invalidates malformed persisted defaults and aborts outstanding writes', async() => {
    const invalidated = vi.fn();
    let signal;
    const persistence = createMediaEditorPersistenceController({
      invalidate: invalidated,
      read: () => 500,
      write: (_key, _value, context) => {
        signal = context.signal;
        return new Promise(() => {});
      }
    });

    expect(persistence.get('textSize', 40, value => value <= 64)).toBe(40);
    expect(persistence.isInvalid('textSize')).toBe(true);
    expect(invalidated).toHaveBeenCalledWith('textSize');
    persistence.set('textSize', 48);
    persistence.dispose();
    expect(signal.aborted).toBe(true);
  });

  it('owns adjustment preview/commit, video quality, crop, text, and brush defaults with history', () => {
    vi.useFakeTimers();
    const item = fixture();

    item.controller.previewAdjustment('brightness', 25);
    expect(item.editorState.isAdjusting).toBe(true);
    expect(item.sceneController.refresh).toHaveBeenCalled();
    item.controller.commitAdjustment('brightness', 0);
    item.controller.setVideoQuality(1080);
    expect(item.mediaState.history.map(entry => entry.path)).toEqual([
      ['adjustments', 'brightness'],
      ['videoQuality']
    ]);

    item.controller.setCropRatio('1x1');
    item.controller.rotateQuarter();
    item.controller.flipImage();
    expect(item.sceneController.setCropRatio).toHaveBeenCalledWith('1x1');
    expect(item.sceneController.rotateQuarter).toHaveBeenCalledOnce();
    expect(item.sceneController.flipImage).toHaveBeenCalledOnce();

    item.controller.addText();
    expect(item.sceneController.addText).toHaveBeenCalledWith([400, 300]);
    const textLayer = {
      id: 4,
      position: [1, 2],
      textInfo: {...item.editorState.currentTextLayerInfo},
      type: 'text'
    };
    item.mediaState.resizableLayers.push(textLayer);
    item.editorState.selectedResizableLayer = 4;
    item.controller.setTextAlignment('right');
    item.controller.setTextStyle('background');
    item.controller.setTextFont('courier');
    item.controller.setTextColor('#0a84ff');
    item.controller.setTextSize(48);
    expect(textLayer.textInfo).toMatchObject({alignment: 'right', color: '#0a84ff', font: 'courier', size: 48, style: 'background'});
    expect(item.mediaState.history.filter(entry => entry.findBy?.id === 4)).toHaveLength(5);

    item.controller.setBrushType('arrow');
    expect(item.editorState.currentBrush.color).toBe('#ffd60a');
    item.controller.setBrushColor('#33c759');
    item.controller.setBrushSize(24);
    expect(item.editorState.previewBrushSize).toBe(24);
    item.controller.finishBrushSize();
    expect(item.editorState.previewBrushSize).toBeUndefined();
    item.controller.setBrushType('eraser');
    expect(item.writes).not.toContainEqual(['brushType', 'eraser']);

    item.controller.dispose();
    vi.useRealTimers();
  });

  it('refreshes scene and tools after session undo/redo', () => {
    const mediaState = {history: [{path: ['rotation'], oldValue: 0, newValue: 1}], redoHistory: [], rotation: 1};
    const editorState = {currentTab: 'crop', selectedResizableLayer: 5};
    const sceneController = {dispose: vi.fn(), refresh: vi.fn()};
    const toolController = {dispose: vi.fn(), refresh: vi.fn()};
    const persistence = {dispose: vi.fn()};
    const session = createMediaEditorSessionController({
      chromeOptions: {canFinish: true, onCancel: vi.fn(), onDone: vi.fn(), viewportWidth: 1000},
      editorState,
      mediaState,
      persistence,
      sceneController,
      toolController
    });

    expect(session.chromeController.undo()).toBe(true);
    expect(sceneController.refresh).toHaveBeenCalledOnce();
    expect(toolController.refresh).toHaveBeenCalledOnce();
    expect(editorState.selectedResizableLayer).toBeUndefined();
    session.dispose();
    expect(persistence.dispose).toHaveBeenCalledOnce();
  });
});

describe('neutral media editor sticker controller', () => {
  it('loads through injected services, cancels stale search, adds selection, and cleans renderers on dispose', async() => {
    const searchSignals = [];
    const renderCleanup = vi.fn();
    const sceneController = {addSticker: vi.fn(() => true)};
    const controller = createMediaEditorStickerController({
      loadGroup: vi.fn(),
      loadRecent: vi.fn(async() => [{id: 1}]),
      loadSet: vi.fn(async() => ({documents: [{id: 3}]})),
      loadSets: vi.fn(async() => ({sets: [{id: 2, title: 'Set'}]})),
      renderSticker: vi.fn(() => renderCleanup),
      renderThumb: vi.fn(() => renderCleanup),
      sceneController,
      search: vi.fn((_query, {signal}) => {
        searchSignals.push(signal);
        return new Promise(resolve => signal.addEventListener('abort', () => resolve([])));
      })
    });

    expect(await controller.start()).toBe(true);
    expect(controller.getState()).toMatchObject({loading: false, recent: [{id: 1}], sets: [{id: 2, title: 'Set'}]});
    await controller.loadSet({id: 2, title: 'Set'});
    expect(controller.getState().sections[0].documents).toEqual([{id: 3}]);

    const first = controller.search('one');
    const second = controller.search('two');
    expect(searchSignals[0].aborted).toBe(true);
    controller.dispose();
    expect(searchSignals[1].aborted).toBe(true);
    await Promise.all([first, second]);

    const other = createMediaEditorStickerController({
      loadGroup: vi.fn(), loadRecent: vi.fn(), loadSet: vi.fn(), loadSets: vi.fn(), search: vi.fn(),
      renderSticker: vi.fn(() => renderCleanup), sceneController
    });
    const element = document.createElement('button');
    other.bindSticker(element, {id: 9});
    expect(other.add({id: 9})).toBe(true);
    expect(sceneController.addSticker).toHaveBeenCalledWith({id: 9});
    other.dispose();
    expect(renderCleanup).toHaveBeenCalledOnce();
  });
});
