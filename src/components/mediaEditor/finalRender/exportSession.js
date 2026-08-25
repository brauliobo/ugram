function cloneSnapshotValue(value, seen = new Map()) {
  if(!value || typeof(value) !== 'object') return value;
  if(seen.has(value)) return seen.get(value);
  if(value instanceof Blob) return value;
  if(value instanceof ArrayBuffer) return value.slice(0);
  if(ArrayBuffer.isView(value)) {
    if(value instanceof DataView) {
      return new DataView(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength));
    }
    return value.slice();
  }

  const clone = Array.isArray(value) ? [] : {};
  seen.set(value, clone);
  Object.keys(value).forEach(key => {
    clone[key] = cloneSnapshotValue(value[key], seen);
  });
  return clone;
}

function freezeSnapshot(value, seen = new Set()) {
  if(
    !value ||
    typeof(value) !== 'object' ||
    value instanceof Blob ||
    value instanceof ArrayBuffer ||
    ArrayBuffer.isView(value) ||
    seen.has(value)
  ) return value;
  seen.add(value);
  Object.keys(value).forEach(key => freezeSnapshot(value[key], seen));
  return Object.freeze(value);
}

function defaultProgressFactory() {
  let value = 0;
  return [() => value, next => value = next];
}

export function createMediaEditorExportSession({
  canImageResultInGIF = false,
  createProgress = defaultProgressFactory,
  dontCreatePreview = false,
  editorState,
  getMediaBlob,
  hasModifications,
  imageQuality,
  imageType = 'image/jpeg',
  isEditingForAvatar = false,
  isVideoAvatarMode = false,
  mediaSrc,
  mediaState,
  mediaType
}) {
  const snapshot = freezeSnapshot({
    editor: cloneSnapshotValue({
      canvasSize: editorState.canvasSize,
      currentTab: editorState.currentTab,
      finalTransform: editorState.finalTransform,
      mediaRatio: editorState.mediaRatio,
      pixelRatio: editorState.pixelRatio,
      sourceWidth: editorState.renderingPayload?.media.width
    }),
    media: cloneSnapshotValue(mediaState),
    options: {
      canImageResultInGIF,
      dontCreatePreview,
      imageQuality,
      imageType,
      isEditingForAvatar,
      isVideoAvatarMode,
      mediaType
    }
  });
  const stickerSources = Object.fromEntries(Object.entries(editorState.stickersLayersInfo).map(([id, info]) => [
    id,
    info.source || info.container?.lastElementChild
  ]));

  return Object.freeze({
    createProgress,
    getMediaBlob,
    hasModifications: !!hasModifications,
    runtime: Object.freeze({
      brushCanvas: editorState.brushCanvas,
      imageCanvas: editorState.imageCanvas,
      mediaSrc,
      stickerSources: Object.freeze(stickerSources)
    }),
    snapshot
  });
}
