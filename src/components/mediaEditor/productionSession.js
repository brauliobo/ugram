import {mediaEditorAdjustmentConfig} from '@components/mediaEditor/adjustmentConfig';
import {createMediaEditorCanvasController} from '@components/mediaEditor/canvas/controller';
import {createMediaEditorPlaybackController} from '@components/mediaEditor/canvas/playbackController';
import {renderMediaEditorTimeline} from '@components/mediaEditor/canvas/timelineRenderer';
import {createMediaEditorExportSession} from '@components/mediaEditor/finalRender/exportSession';
import {pushMediaStateHistory, updateMediaStateClone} from '@components/mediaEditor/history';
import {createMediaEditorSessionController} from '@components/mediaEditor/sessionController';
import {
  createDefaultMediaEditorState,
  createEditingMediaState,
  deriveCanFinish,
  hasMediaStateModifications
} from '@components/mediaEditor/state';
import {approximateDeepEqual, brushDefaults, textLayerInfoDefaults} from '@components/mediaEditor/utils';
import {doubleRaf} from '@helpers/schedulers';

export function createMediaEditorProductionSession(props, services) {
  const listeners = new Set();
  const {initialMediaState, mediaState} = createEditingMediaState({
    adjustmentsConfig: mediaEditorAdjustmentConfig,
    editingMediaState: props.editingMediaState,
    isVideoAvatarMode: props.isVideoAvatarMode
  });
  const editorState = createDefaultMediaEditorState({
    brushDefaults,
    devicePixelRatio: window.devicePixelRatio,
    textLayerInfoDefaults
  });
  if(props.initialTab) {
    editorState.currentTab = props.initialTab;
    if(props.initialTab === 'crop') editorState.cropTabAnimationProgress = 1;
  }

  let closed = false;
  let closeTimer;
  let disposed = false;
  let exportResult;
  let navigationCleanup;
  let overlayElement;
  let overlayActive = false;
  let nextLayerId = Math.max(Date.now(), ...mediaState.resizableLayers.map(layer => Number(layer.id) || 0)) + 1;
  let state = {error: undefined, progress: undefined, ready: false};
  const snapshot = () => ({...state});
  const notify = () => {
    if(disposed) return;
    const next = snapshot();
    listeners.forEach(listener => listener(next));
  };
  const setState = next => {
    state = {...state, ...next};
    notify();
  };
  const hasModifications = () => hasMediaStateModifications(
    initialMediaState,
    mediaState,
    approximateDeepEqual
  );
  const canFinish = () => deriveCanFinish(props.canFinishWithoutChanges, hasModifications());
  const setOverlayActive = active => {
    if(overlayActive === active) return;
    overlayActive = active;
    services.overlay.setActive(active);
  };
  const finishClose = hasGif => {
    if(closed || disposed) return;
    closed = true;
    overlayElement?.classList.add('media-editor__overlay--hidden');
    closeTimer = setTimeout(() => {
      closeTimer = undefined;
      if(!disposed) props.onClose(hasGif);
    }, 200);
  };
  const requestClose = async(finished = false, hasGif = false) => {
    if(closed || disposed) return false;
    if(!finished && hasModifications()) {
      try {
        await services.confirmDiscard();
      } catch {
        return false;
      }
    }
    finishClose(hasGif);
    return true;
  };
  const createProgress = () => {
    let progress = 0;
    return [() => progress, next => {
      progress = next;
      setState({progress});
    }];
  };
  const actions = {
    pushToHistory: item => pushMediaStateHistory(mediaState, item),
    updateMediaStateClone: callback => updateMediaStateClone(initialMediaState, callback)
  };

  let controllers;
  const onDone = async() => {
    setState({error: undefined, progress: 0});
    try {
      const createResult = props.createFinalResult ||
        (await import('@components/mediaEditor/finalRender/createFinalResult')).createFinalResult;
      exportResult = await createResult(createMediaEditorExportSession({
        canImageResultInGIF: props.canImageResultInGIF,
        createProgress,
        dontCreatePreview: props.dontCreatePreview,
        editorState,
        getMediaBlob: props.getMediaBlob,
        hasModifications: hasModifications(),
        imageQuality: props.imageQuality,
        imageType: props.imageType,
        isEditingForAvatar: props.isEditingForAvatar,
        isVideoAvatarMode: props.isVideoAvatarMode,
        mediaSrc: props.mediaSrc,
        mediaState,
        mediaType: props.mediaType
      }));
      if(disposed || closed) {
        exportResult.cancel?.();
        return;
      }
      setOverlayActive(false);
      const hasVideoResult = exportResult.isVideo;
      props.onEditFinish(exportResult);
      exportResult = undefined;
      await requestClose(true, hasVideoResult);
    } catch(error) {
      exportResult?.cancel?.();
      exportResult = undefined;
      if(!closed && !disposed) {
        setOverlayActive(true);
        setState({error, progress: undefined});
      }
    }
  };

  const canvasController = createMediaEditorCanvasController({
    activeTool: editorState.currentTab,
    direction: services.direction,
    onTransform: transform => Object.assign(editorState.finalTransform, transform),
    pixelRatio: editorState.pixelRatio
  });
  const playbackController = props.mediaType === 'video' ? createMediaEditorPlaybackController({
    cropEnd: mediaState.videoCropStart + mediaState.videoCropLength,
    cropStart: mediaState.videoCropStart,
    currentTime: mediaState.currentVideoTime,
    isVideoAvatarMode: props.isVideoAvatarMode,
    muted: mediaState.videoMuted,
    onChange: playback => {
      mediaState.currentVideoTime = playback.currentTime;
      mediaState.videoCropStart = playback.cropStart;
      mediaState.videoCropLength = playback.cropLength;
      mediaState.videoMuted = playback.muted;
      mediaState.videoThumbnailPosition = playback.thumbnailPosition;
      controllers?.chromeController.refresh();
    },
    onFrame: video => controllers?.sceneController.drawVideoFrame(video),
    onPlaybackError: error => setState({error}),
    onRenderTimeline: options => void renderMediaEditorTimeline({...options, source: props.mediaSrc}),
    source: props.mediaSrc,
    thumbnailPosition: mediaState.videoThumbnailPosition
  }) : undefined;

  controllers = createMediaEditorSessionController({
    actions,
    chromeOptions: {
      canFinish,
      direction: services.direction,
      onCancel: () => void requestClose(),
      onDone,
      onTabChange: key => {
        canvasController.setActiveTool(key);
        controllers?.sceneController.refresh();
        controllers?.toolController.refresh();
      }
    },
    editorState,
    mediaState,
    sceneOptions: {
      direction: services.direction,
      isEditingForAvatar: props.isEditingForAvatar,
      mediaSrc: props.mediaSrc,
      mediaType: props.mediaType,
      nextLayerId: () => nextLayerId++,
      onChange: () => controllers?.chromeController.refresh(),
      onImageReady: async canvas => {
        try {
          await props.onCanvasReady(canvas);
          if(disposed) return;
          editorState.isReady = true;
          setState({ready: true});
          props.onImageRendered();
        } catch(error) {
          setState({error});
        }
      }
    },
    stickerOptions: {
      loadGroup: services.stickers.loadGroup,
      loadRecent: services.stickers.loadRecent,
      loadSet: services.stickers.loadSet,
      loadSets: services.stickers.loadSets,
      search: services.stickers.search
    },
    toolOptions: {
      canImageResultInGIF: props.canImageResultInGIF,
      isEditingForAvatar: props.isEditingForAvatar,
      isVideoAvatarMode: props.isVideoAvatarMode,
      mediaType: props.mediaType,
      onChange: () => controllers?.chromeController.refresh()
    }
  });

  return {
    canvasController,
    chromeController: controllers.chromeController,
    editorState,
    getState: snapshot,
    labels: services.labels,
    mediaSrc: props.mediaSrc,
    mediaState,
    playbackController,
    sceneController: controllers.sceneController,
    stickerManager: services.stickers.manager,
    subscribe(listener) {
      if(disposed) return () => {};
      listeners.add(listener);
      listener(snapshot());
      return () => listeners.delete(listener);
    },
    toolController: controllers.toolController,
    async start(element) {
      if(disposed || overlayElement) return;
      overlayElement = element;
      navigationCleanup = services.navigation.push(() => void requestClose());
      setOverlayActive(true);
      overlayElement.classList.add('media-editor__overlay--hidden');
      await doubleRaf();
      if(disposed) return;
      overlayElement.focus();
      overlayElement.classList.remove('media-editor__overlay--hidden');
    },
    dispose() {
      if(disposed) return;
      disposed = true;
      exportResult?.cancel?.();
      exportResult = undefined;
      clearTimeout(closeTimer);
      closeTimer = undefined;
      navigationCleanup?.();
      navigationCleanup = undefined;
      setOverlayActive(false);
      playbackController?.dispose();
      canvasController.dispose();
      controllers.dispose();
      listeners.clear();
      overlayElement = undefined;
    }
  };
}
