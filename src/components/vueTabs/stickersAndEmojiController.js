import {
  applyStickerSetOrder,
  moveStickerSetToTop,
  removeStickerSet,
  upsertStickerSet
} from '@components/vueTabs/stickersAndEmojiModel';
import backend, {BACKEND_EVENTS} from '@backend';

function createSnapshot() {
  return {
    status: 'loading',
    stickerSets: [],
    myStickerSets: [],
    myStickersCount: 0,
    quickReactionDocument: undefined,
    stickersError: false,
    myStickersError: false,
    quickReactionError: false
  };
}

export function createStickersAndEmojiController(options) {
  const listeners = new Set();
  let snapshot = createSnapshot();
  let disposed = false;
  let hasLoaded = false;
  let requestId = 0;

  const emit = () => {
    if(disposed)
      return;
    snapshot = {...snapshot, stickerSets: [...snapshot.stickerSets]};
    listeners.forEach((listener) => listener(snapshot));
  };
  const onInstalled = (set) => {
    snapshot.stickerSets = upsertStickerSet(snapshot.stickerSets, set, true);
    emit();
  };
  const onDeleted = (set) => {
    const nextStickerSets = removeStickerSet(snapshot.stickerSets, set.id);
    const nextMyStickerSets = removeStickerSet(snapshot.myStickerSets, set.id);
    if(
      nextStickerSets.length === snapshot.stickerSets.length &&
      nextMyStickerSets.length === snapshot.myStickerSets.length
    ) {
      return;
    }
    snapshot.stickerSets = nextStickerSets;
    snapshot.myStickerSets = nextMyStickerSets;
    emit();
  };
  const onOrder = ({type, order}) => {
    if(type !== 'stickers')
      return;
    snapshot.stickerSets = applyStickerSetOrder(snapshot.stickerSets, order);
    emit();
  };
  const onTop = (id) => {
    const nextStickerSets = moveStickerSetToTop(snapshot.stickerSets, id);
    if(
      nextStickerSets.length === snapshot.stickerSets.length &&
      nextStickerSets.every((item, index) => item === snapshot.stickerSets[index])
    ) {
      return;
    }
    snapshot.stickerSets = nextStickerSets;
    emit();
  };
  const onAuthoringUpdate = (result) => {
    const set = result?.set || result;
    if(!set?.id)
      return;
    snapshot.myStickerSets = upsertStickerSet(snapshot.myStickerSets, set);
    emit();
  };
  const onQuickReaction = () => void loadQuickReaction();
  const listen = (name, handler) => options.eventSource?.addEventListener(name, handler);
  const unlisten = (name, handler) => options.eventSource?.removeEventListener(name, handler);

  listen(BACKEND_EVENTS.STICKERS_INSTALLED, onInstalled);
  listen(BACKEND_EVENTS.STICKERS_DELETED, onDeleted);
  listen(BACKEND_EVENTS.STICKERS_ORDER, onOrder);
  listen(BACKEND_EVENTS.STICKERS_TOP, onTop);
  listen(BACKEND_EVENTS.STICKER_SET_UPDATED, onAuthoringUpdate);
  listen(BACKEND_EVENTS.QUICK_REACTION, onQuickReaction);

  async function loadQuickReaction() {
    const currentRequest = requestId;
    snapshot = {...snapshot, quickReactionError: false};
    emit();
    try {
      const reaction = await backend.reactions.getQuickReaction();
      const document = backend.model.reaction.isAvailableReaction(reaction) ? reaction.static_icon : await backend.stickers.getCustomEmojiDocument(reaction.document_id);
      if(disposed || currentRequest !== requestId)
        return false;
      snapshot = {...snapshot, quickReactionDocument: document, quickReactionError: !document};
      emit();
      return !!document;
    } catch(error) {
      if(disposed || currentRequest !== requestId)
        return false;
      snapshot = {...snapshot, quickReactionError: true};
      emit();
      options.onError?.(error);
      return false;
    }
  }

  async function loadStickerSets() {
    const currentRequest = requestId;
    snapshot = {...snapshot, stickersError: false};
    emit();
    try {
      const allStickers = await backend.stickers.getAllStickers();
      if(disposed || currentRequest !== requestId || !backend.model.media.isAllStickersResult(allStickers))
        return false;
      snapshot = {...snapshot, stickerSets: allStickers.sets};
      emit();
      return true;
    } catch(error) {
      if(disposed || currentRequest !== requestId)
        return false;
      snapshot = {...snapshot, stickersError: true};
      emit();
      options.onError?.(error);
      return false;
    }
  }
  async function loadMyStickerSets() {
    const currentRequest = requestId;
    snapshot = {...snapshot, myStickersError: false};
    emit();
    try {
      const result = await backend.stickers.getMyStickerSets();
      if(disposed || currentRequest !== requestId)
        return false;
      snapshot = {...snapshot, myStickersCount: result?.count || 0, myStickerSets: (result?.sets || []).map(({set}) => set)};
      emit();
      return true;
    } catch(error) {
      if(disposed || currentRequest !== requestId)
        return false;
      snapshot = {...snapshot, myStickersError: true};
      emit();
      options.onError?.(error);
      return false;
    }
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async load() {
      requestId++;
      if(!hasLoaded) {
        snapshot = {...createSnapshot()};
        emit();
      }
      await Promise.all([loadStickerSets(), loadMyStickerSets(), loadQuickReaction()]);
      if(disposed)
        return false;
      if(!snapshot.stickersError) {
        hasLoaded = true;
      }
      const nextStatus = snapshot.stickersError ?
        (hasLoaded && snapshot.stickerSets.length ? 'ready' : 'error') :
        (snapshot.stickerSets.length ? 'ready' : 'empty');
      snapshot = {...snapshot, status: nextStatus};
      emit();
      return !snapshot.stickersError;
    },
    reorder(order) {
      snapshot.stickerSets = applyStickerSetOrder(snapshot.stickerSets, order);
      emit();
      return backend.stickers.reorderStickerSets(order);
    },
    dispose() {
      if(disposed)
        return;
      disposed = true;
      requestId++;
      unlisten(BACKEND_EVENTS.STICKERS_INSTALLED, onInstalled);
      unlisten(BACKEND_EVENTS.STICKERS_DELETED, onDeleted);
      unlisten(BACKEND_EVENTS.STICKERS_ORDER, onOrder);
      unlisten(BACKEND_EVENTS.STICKERS_TOP, onTop);
      unlisten(BACKEND_EVENTS.STICKER_SET_UPDATED, onAuthoringUpdate);
      unlisten(BACKEND_EVENTS.QUICK_REACTION, onQuickReaction);
      listeners.clear();
    }
  };
}
