import {requireHostProxy} from '@/host/runtime';
import objectUrls from '@/host/objectUrls';
import state from '@/host/state';
import tabs from '@/host/tabs';
import workers from '@/host/workers';

export default function createHostOperations(scope) {
  return {
    botStorage: Object.freeze({
      clear: (botId) => scope.managers.appBotsManager.clearBotDeviceStorage(botId),
      get: (botId, key) => scope.managers.appBotsManager.readBotDeviceStorage(botId, key),
      getInternal: (botId, key) => scope.managers.appBotsManager.readBotInternalStorage(botId, key),
      set: (botId, key, value) => scope.managers.appBotsManager.writeBotDeviceStorage(botId, key, value),
      setInternal: (botId, key, value) => scope.managers.appBotsManager.writeBotInternalStorage(botId, key, value)
    }),
    caches: {
      peekThumbContext: (media, thumbSize, key) => requireHostProxy('caches.peekThumbContext').getCacheContext(media, thumbSize, key),
      clearColoredStickerThumbs: () => scope.managers.thumbsStorage.clearColoredStickerThumbs(),
      deleteThumbContext: (media, thumbSize, key) => scope.managers.thumbsStorage.deleteCacheContext(media, thumbSize, key),
      fixChromiumMp4: (src) => scope.managers.appDocsManager.fixChromiumMp4(src),
      getStickerThumb: (docId, toneIndex) => scope.managers.thumbsStorage.getStickerCachedThumb(docId, toneIndex),
      getThumbContext: (media, thumbSize, key) => scope.managers.thumbsStorage.getCacheContext(media, thumbSize, key),
      saveStickerThumb: (docId, blob, width, height, toneIndex) =>
        scope.managers.thumbsStorage.saveStickerPreview(docId, blob, width, height, toneIndex),
      saveStrippedThumb: (docId, bytes) => scope.managers.appDocsManager.saveWebPConvertedStrippedThumb(docId, bytes)
    },
    downloads: Object.freeze({
      setQueue: (queueId) => scope.managers.apiFileManager.setQueueId(queueId)
    }),
    objectUrls,
    tabs,
    workers,
    state: {
      ...state,
      get: () => scope.managers.appStateManager.getState(),
      push: (key, value, direct, onlyLocal) => scope.managers.appStateManager.pushToState(key, value, direct, onlyLocal),
      setByKey: (key, value) => scope.managers.appStateManager.setByKey(key, value)
    },
    events: {
      emit: (name, ...args) => scope.dispatchEvent(name, ...args),
      emitLocal: (name, ...args) => scope.dispatchEventSingle(name, ...args)
    }
  };
}
