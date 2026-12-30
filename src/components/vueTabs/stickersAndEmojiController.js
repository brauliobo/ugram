import {
  applyStickerSetOrder,
  moveStickerSetToTop,
  removeStickerSet,
  upsertStickerSet
} from '@components/vueTabs/stickersAndEmojiModel';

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

  listen('stickers_installed', onInstalled);
  listen('stickers_deleted', onDeleted);
  listen('stickers_order', onOrder);
  listen('stickers_top', onTop);
  listen('sticker_set_updated', onAuthoringUpdate);
  listen('quick_reaction', onQuickReaction);

  async function loadQuickReaction() {
    const currentRequest = requestId;
    snapshot = {...snapshot, quickReactionError: false};
    emit();
    try {
      const reaction = await options.reactionsManager.getQuickReaction();
      const document = reaction._ === 'availableReaction' ? reaction.static_icon : await options.emojiManager.getCustomEmojiDocument(reaction.document_id);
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
      const allStickers = await options.stickersManager.getAllStickers();
      if(disposed || currentRequest !== requestId || allStickers._ !== 'messages.allStickers')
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
    if(typeof options.stickersManager.getMyStickerSets !== 'function')
      return true;
    const currentRequest = requestId;
    snapshot = {...snapshot, myStickersError: false};
    emit();
    try {
      const result = await options.stickersManager.getMyStickerSets();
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
      return options.stickersManager.reorderStickerSets(order);
    },
    dispose() {
      if(disposed)
        return;
      disposed = true;
      requestId++;
      unlisten('stickers_installed', onInstalled);
      unlisten('stickers_deleted', onDeleted);
      unlisten('stickers_order', onOrder);
      unlisten('stickers_top', onTop);
      unlisten('sticker_set_updated', onAuthoringUpdate);
      unlisten('quick_reaction', onQuickReaction);
      listeners.clear();
    }
  };
}
