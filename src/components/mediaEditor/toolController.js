import {mediaEditorAdjustmentConfig} from '@components/mediaEditor/adjustmentConfig';
import {createMediaEditorColorController, mediaEditorColorSwatches} from '@components/mediaEditor/colorController';
import {createMediaEditorPersistenceController} from '@components/mediaEditor/persistenceController';
import {availableQualityHeights, brushDefaults, fontInfoMap, snapToAvailableQuality, textLayerInfoDefaults} from '@components/mediaEditor/utils';

export const mediaEditorCropRatios = Object.freeze([
  {key: undefined, ratio: undefined},
  {key: 'original', ratio: undefined},
  {key: '1x1', ratio: 1},
  {key: '3x2', ratio: 3 / 2},
  {key: '2x3', ratio: 2 / 3},
  {key: '4x3', ratio: 4 / 3},
  {key: '3x4', ratio: 3 / 4},
  {key: '5x4', ratio: 5 / 4},
  {key: '4x5', ratio: 4 / 5},
  {key: '7x5', ratio: 7 / 5},
  {key: '5x7', ratio: 5 / 7},
  {key: '16x9', ratio: 16 / 9},
  {key: '9x16', ratio: 9 / 16}
]);
export const mediaEditorTextAlignments = Object.freeze(['left', 'center', 'right']);
export const mediaEditorTextStyles = Object.freeze(['normal', 'outline', 'background']);
export const mediaEditorBrushes = Object.freeze(['pen', 'arrow', 'brush', 'neon', 'blur', 'eraser']);
export const MEDIA_EDITOR_TEXT_SIZE = Object.freeze({max: 64, min: 16});
export const MEDIA_EDITOR_BRUSH_SIZE = Object.freeze({max: 32, min: 2});

const isOneOf = values => value => values.includes(value);
const isSize = range => value => Number.isInteger(value) && value >= range.min && value <= range.max;
const brushColorDefaults = {
  arrow: '#ffd60a',
  brush: '#ff8901',
  neon: '#62e5e0',
  pen: '#fe4438'
};

export function createMediaEditorToolController(options) {
  const listeners = new Set();
  const cleanups = [];
  const persistence = options.persistence || createMediaEditorPersistenceController();
  const textColor = createMediaEditorColorController({
    defaultColor: textLayerInfoDefaults.color,
    key: 'textColor',
    persistence
  });
  const brushColors = Object.fromEntries(Object.entries(brushColorDefaults).map(([brush, defaultColor]) => [brush,
    createMediaEditorColorController({defaultColor, key: ['colorByBrush', brush], persistence})
  ]));
  const savedFont = persistence.get('textFont', textLayerInfoDefaults.font, value => value in fontInfoMap);
  const savedAlignment = persistence.get('textAlignment', textLayerInfoDefaults.alignment, isOneOf(mediaEditorTextAlignments));
  const savedStyle = persistence.get('textStyle', textLayerInfoDefaults.style, isOneOf(mediaEditorTextStyles));
  const savedTextSize = persistence.get('textSize', textLayerInfoDefaults.size, isSize(MEDIA_EDITOR_TEXT_SIZE));
  const savedBrushSize = persistence.get('brushSize', brushDefaults.size, isSize(MEDIA_EDITOR_BRUSH_SIZE));
  const savedBrush = persistence.get('brushType', brushDefaults.brush, isOneOf(mediaEditorBrushes.slice(0, -1)));
  let disposed = false;
  let adjustmentTimer;
  let brushPreviewTimer;
  let stickerState = options.stickerController?.getState();

  Object.assign(options.editorState.currentTextLayerInfo, {
    alignment: savedAlignment,
    color: textColor.getState().value,
    font: savedFont,
    size: savedTextSize,
    style: savedStyle
  });
  Object.assign(options.editorState.currentBrush, {
    brush: savedBrush,
    color: brushColors[savedBrush]?.getState().value || brushDefaults.color,
    size: savedBrushSize
  });

  const qualitySteps = () => {
    const height = options.maxVideoQuality?.() || options.editorState.mediaSize?.[1] || 0;
    const maximum = snapToAvailableQuality(height);
    return availableQualityHeights.filter(value => value <= maximum).map(value => ({label: `${value}p`, value}));
  };
  const findSelectedTextLayer = () => options.mediaState.resizableLayers.find(layer =>
    layer.id === options.editorState.selectedResizableLayer && layer.type === 'text'
  );
  const snapshot = () => ({
    adjustments: Object.fromEntries(mediaEditorAdjustmentConfig.map(({key}) => [key, options.mediaState.adjustments[key]])),
    brush: {...options.editorState.currentBrush},
    brushes: mediaEditorBrushes.filter(brush => brush !== 'blur' || options.mediaType === 'image').map(brush => ({
      brush,
      color: brushColors[brush]?.getState().value
    })),
    canShowQuality: !options.isVideoAvatarMode &&
      (options.canShowVideoQuality ? !!options.canShowVideoQuality() : options.mediaType === 'video') &&
      qualitySteps().length > 1,
    cropRatio: options.editorState.fixedImageRatioKey,
    cropRatios: mediaEditorCropRatios.map(item => ({
      ...item,
      disabled: !!options.isEditingForAvatar && item.key !== '1x1'
    })),
    fonts: Object.entries(fontInfoMap).map(([font, info]) => ({font, ...info})),
    hasBrushColor: !!brushColors[options.editorState.currentBrush.brush],
    isAdjusting: options.editorState.isAdjusting,
    previewBrushSize: options.editorState.previewBrushSize,
    qualitySteps: qualitySteps(),
    stickers: stickerState,
    swatches: mediaEditorColorSwatches,
    text: {...options.editorState.currentTextLayerInfo},
    textColor: textColor.getState(),
    videoQuality: options.mediaState.videoQuality
  });
  const notify = () => {
    if(disposed) return;
    const next = snapshot();
    listeners.forEach(listener => listener(next));
    options.onChange?.(next);
  };
  const pushHistory = item => options.actions.pushToHistory(item);
  const persistText = (key, value) => persistence.set(`text${key[0].toUpperCase()}${key.slice(1)}`, value);
  const setTextProperty = (key, value) => {
    if(disposed || options.editorState.currentTextLayerInfo[key] === value) return false;
    const layer = findSelectedTextLayer();
    const oldValue = layer ? structuredClone(layer) : undefined;
    options.editorState.currentTextLayerInfo[key] = value;
    if(layer) {
      layer.textInfo[key] = value;
      const index = options.mediaState.resizableLayers.findIndex(item => item.id === layer.id);
      pushHistory({
        findBy: {id: layer.id},
        newValue: structuredClone(layer),
        oldValue,
        path: ['resizableLayers', index]
      });
    }
    notify();
    return true;
  };

  if(options.stickerController) cleanups.push(options.stickerController.subscribe(next => {
    stickerState = next;
    notify();
  }));

  const controller = {
    getState: snapshot,
    subscribe(listener) {
      if(disposed) return () => {};
      listeners.add(listener);
      listener(snapshot());
      return () => listeners.delete(listener);
    },
    refresh: notify,
    start() {
      return options.stickerController?.start();
    },
    previewAdjustment(key, value) {
      if(disposed || !(key in options.mediaState.adjustments)) return false;
      options.mediaState.adjustments[key] = value;
      options.editorState.isAdjusting = true;
      clearTimeout(adjustmentTimer);
      adjustmentTimer = setTimeout(() => {
        options.editorState.isAdjusting = false;
        notify();
      }, 800);
      options.sceneController.refresh();
      notify();
      return true;
    },
    commitAdjustment(key, oldValue) {
      const newValue = options.mediaState.adjustments[key];
      options.editorState.isAdjusting = false;
      clearTimeout(adjustmentTimer);
      if(oldValue !== newValue) pushHistory({newValue, oldValue, path: ['adjustments', key]});
      notify();
    },
    setVideoQuality(value) {
      if(disposed || options.mediaState.videoQuality === value) return false;
      const oldValue = options.mediaState.videoQuality;
      options.mediaState.videoQuality = value;
      pushHistory({newValue: value, oldValue, path: ['videoQuality']});
      notify();
      return true;
    },
    setCropRatio(key) {
      const changed = options.sceneController.setCropRatio(key || undefined);
      if(changed) notify();
      return changed;
    },
    rotateQuarter() {
      const changed = options.sceneController.rotateQuarter();
      if(changed) notify();
      return changed;
    },
    flipImage() {
      const changed = options.sceneController.flipImage();
      if(changed) notify();
      return changed;
    },
    addText() {
      const size = options.editorState.canvasSize;
      return !!size && options.sceneController.addText([size[0] / 2, size[1] / 2]);
    },
    setTextAlignment(value) {
      if(!mediaEditorTextAlignments.includes(value)) return false;
      persistence.set('textAlignment', value);
      return setTextProperty('alignment', value);
    },
    setTextStyle(value) {
      if(!mediaEditorTextStyles.includes(value)) return false;
      persistence.set('textStyle', value);
      return setTextProperty('style', value);
    },
    setTextFont(value) {
      if(!(value in fontInfoMap)) return false;
      persistence.set('textFont', value);
      return setTextProperty('font', value);
    },
    setTextSize(value) {
      if(!isSize(MEDIA_EDITOR_TEXT_SIZE)(value)) return false;
      persistText('size', value);
      return setTextProperty('size', value);
    },
    setTextColor(value) {
      if(!textColor.set(value)) return false;
      return setTextProperty('color', textColor.getState().value);
    },
    setBrushType(value) {
      if(!mediaEditorBrushes.includes(value)) return false;
      options.editorState.currentBrush.brush = value;
      if(value !== 'eraser') persistence.set('brushType', value);
      const color = brushColors[value]?.getState().value;
      if(color) options.editorState.currentBrush.color = color;
      notify();
      return true;
    },
    setBrushColor(value) {
      const colors = brushColors[options.editorState.currentBrush.brush];
      if(!colors?.set(value)) return false;
      options.editorState.currentBrush.color = colors.getState().value;
      notify();
      return true;
    },
    setBrushSize(value) {
      if(!isSize(MEDIA_EDITOR_BRUSH_SIZE)(value)) return false;
      options.editorState.currentBrush.size = value;
      options.editorState.previewBrushSize = value;
      persistence.set('brushSize', value);
      clearTimeout(brushPreviewTimer);
      brushPreviewTimer = setTimeout(() => {
        options.editorState.previewBrushSize = undefined;
        options.sceneController.refresh();
        notify();
      }, 1000);
      options.sceneController.refresh();
      notify();
      return true;
    },
    finishBrushSize() {
      clearTimeout(brushPreviewTimer);
      options.editorState.previewBrushSize = undefined;
      options.sceneController.refresh();
      notify();
    },
    stickers: options.stickerController,
    dispose() {
      if(disposed) return;
      disposed = true;
      clearTimeout(adjustmentTimer);
      clearTimeout(brushPreviewTimer);
      cleanups.splice(0).forEach(cleanup => cleanup());
      textColor.dispose();
      Object.values(brushColors).forEach(colors => colors.dispose());
      options.stickerController?.dispose();
      if(!options.persistence) persistence.dispose();
      listeners.clear();
    }
  };

  return controller;
}
