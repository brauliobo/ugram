import exceptKeys from '@helpers/object/exceptKeys';

export var SetVideoTimeFlags;
(function(SetVideoTimeFlags) {
  SetVideoTimeFlags[SetVideoTimeFlags.Redraw = 1] = 'Redraw';
  SetVideoTimeFlags[SetVideoTimeFlags.UpdateCursor = 2] = 'UpdateCursor';
  SetVideoTimeFlags[SetVideoTimeFlags.UpdateVideo = 4] = 'UpdateVideo';
})(SetVideoTimeFlags || (SetVideoTimeFlags = {}));

export const MEDIA_STATE_TRANSIENT_KEYS = ['history', 'redoHistory', 'currentVideoTime'];

export function createDefaultEditingMediaState(adjustmentsConfig) {
  return {
    scale: 1,
    rotation: 0,
    translation: [0, 0],
    flip: [1, 1],
    currentImageRatio: 0,
    currentVideoTime: 0,
    videoCropStart: 0,
    videoCropLength: 1,
    videoThumbnailPosition: 0,
    videoMuted: false,
    videoQuality: 0,
    adjustments: Object.fromEntries(adjustmentsConfig.map(entry => [entry.key, 0])),
    resizableLayers: [],
    brushDrawnLines: [],
    history: [],
    redoHistory: []
  };
}

export function createDefaultMediaEditorState({
  brushDefaults,
  devicePixelRatio,
  textLayerInfoDefaults
}) {
  return {
    isReady: false,
    pixelRatio: devicePixelRatio,
    renderingPayload: undefined,
    currentTab: 'adjustments',
    cropTabAnimationProgress: 0,
    mediaSize: undefined,
    canvasSize: undefined,
    fixedImageRatioKey: undefined,
    finalTransform: {
      flip: [1, 1],
      rotation: 0,
      scale: 1,
      translation: [0, 0]
    },
    currentTextLayerInfo: structuredClone(textLayerInfoDefaults),
    selectedResizableLayer: undefined,
    stickersLayersInfo: {},
    currentBrush: structuredClone(brushDefaults),
    previewBrushSize: undefined,
    resizeHandlesContainer: undefined,
    isAdjusting: false,
    isMoving: false,
    isPlaying: false
  };
}

export function createEditingMediaState({adjustmentsConfig, editingMediaState, isVideoAvatarMode}) {
  const mediaState = editingMediaState ?
    structuredClone(editingMediaState) :
    createDefaultEditingMediaState(adjustmentsConfig);
  const initialMediaState = structuredClone(mediaState);

  // Video-avatar mode forces audio off, since profile videos have no sound.
  if(isVideoAvatarMode) mediaState.videoMuted = true;

  return {initialMediaState, mediaState};
}

export function getComparableMediaState(mediaState) {
  return exceptKeys(mediaState, MEDIA_STATE_TRANSIENT_KEYS);
}

export function hasMediaStateModifications(initialMediaState, mediaState, isEqual) {
  return !isEqual(
    getComparableMediaState(initialMediaState),
    getComparableMediaState(mediaState)
  );
}

export function deriveCanFinish(canFinishWithoutChanges, hasModifications) {
  return canFinishWithoutChanges || hasModifications;
}
