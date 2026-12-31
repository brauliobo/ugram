import {getStickerSetInputByStickerSet} from '@lib/appManagers/utils/stickers/getStickerSetInput';
import backend from '@backend';

function createSnapshot(set) {
  return {
    status: 'loading',
    set,
    documents: [],
    changing: false,
    error: undefined
  };
}

export function createStickerSetPreviewController(options) {
  const listeners = new Set();
  let snapshot = createSnapshot(options.set);
  let disposed = false;
  let requestId = 0;

  const emit = () => {
    if(disposed)
      return;
    snapshot = {...snapshot, documents: [...snapshot.documents]};
    listeners.forEach((listener) => listener(snapshot));
  };
  const updateSet = (set) => {
    if(String(set.id) !== String(snapshot.set.id))
      return;
    snapshot = {...snapshot, set};
    emit();
  };
  const onInstalled = (set) => updateSet(set);
  const onDeleted = (set) => updateSet(set);

  options.eventSource?.addEventListener('stickers_installed', onInstalled);
  options.eventSource?.addEventListener('stickers_deleted', onDeleted);

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async load() {
      const currentRequest = ++requestId;
      snapshot = {...createSnapshot(snapshot.set)};
      emit();
      try {
        const full = await backend.stickers.getStickerSet(getStickerSetInputByStickerSet(snapshot.set));
        if(disposed || currentRequest !== requestId)
          return false;
        if(!full) {
          snapshot = {...snapshot, status: 'empty'};
          emit();
          return true;
        }
        snapshot = {
          ...snapshot,
          status: 'ready',
          set: full.set,
          documents: full.documents.filter((document) => document?._ === 'document')
        };
        emit();
        return true;
      } catch(error) {
        if(disposed || currentRequest !== requestId)
          return false;
        snapshot = {...snapshot, status: 'error', error};
        emit();
        options.onError?.(error);
        return false;
      }
    },
    async toggle() {
      if(disposed || snapshot.changing)
        return false;
      snapshot = {...snapshot, changing: true};
      emit();
      try {
        const changed = await backend.stickers.toggleStickerSet(snapshot.set);
        if(disposed)
          return false;
        snapshot = {...snapshot, changing: false};
        emit();
        return changed;
      } catch(error) {
        if(disposed)
          return false;
        snapshot = {...snapshot, changing: false, error};
        emit();
        options.onError?.(error);
        return false;
      }
    },
    dispose() {
      if(disposed)
        return;
      disposed = true;
      requestId++;
      options.eventSource?.removeEventListener('stickers_installed', onInstalled);
      options.eventSource?.removeEventListener('stickers_deleted', onDeleted);
      listeners.clear();
    }
  };
}
