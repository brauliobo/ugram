import {createMediaEditorSceneController} from '@components/mediaEditor/canvas/sceneController';
import {createMediaEditorController} from '@components/mediaEditor/controller';
import {pushMediaStateHistory} from '@components/mediaEditor/history';
import {createMediaEditorPersistenceController} from '@components/mediaEditor/persistenceController';
import {createMediaEditorStickerController} from '@components/mediaEditor/stickerController';
import {createMediaEditorToolController} from '@components/mediaEditor/toolController';

export function createMediaEditorSessionController(options) {
  let disposed = false;
  const actions = {
    ...options.actions,
    pushToHistory: item => pushMediaStateHistory(options.mediaState, item)
  };
  const persistence = options.persistence || createMediaEditorPersistenceController(options.persistenceOptions);
  const sceneController = options.sceneController || createMediaEditorSceneController({
    ...options.sceneOptions,
    actions,
    editorState: options.editorState,
    mediaState: options.mediaState
  });
  const stickerController = options.stickerController || (options.stickerOptions ?
    createMediaEditorStickerController({...options.stickerOptions, sceneController}) :
    undefined);
  const toolController = options.toolController || createMediaEditorToolController({
    ...options.toolOptions,
    actions,
    editorState: options.editorState,
    mediaState: options.mediaState,
    persistence,
    sceneController,
    stickerController
  });
  const refresh = () => {
    sceneController.refresh();
    toolController.refresh();
    options.onHistoryRefresh?.();
  };
  const chromeController = createMediaEditorController({
    ...options.chromeOptions,
    editorState: options.editorState,
    mediaState: options.mediaState,
    onHistoryMove: refresh
  });

  return {
    chromeController,
    persistence,
    sceneController,
    stickerController,
    toolController,
    refresh,
    dispose() {
      if(disposed) return;
      disposed = true;
      chromeController.dispose();
      toolController.dispose();
      sceneController.dispose();
      persistence.dispose();
    }
  };
}
