import {filterStickerSets} from '@components/vueTabs/stickersModel';
import backend, {BACKEND_EVENTS} from '@backend';
import {StickerSetRefKind} from '@backend/model';

function createSnapshot() {
  return {status: 'loading', isLoading: false, query: '', sets: [], documents: {}, installed: {}, changing: {}};
}

export function createStickersController(options) {
  const listeners = new Set();
  let snapshot = createSnapshot();
  let disposed = false;
  let requestId = 0;
  const emit = () => {
    if(disposed)
      return;
    snapshot = {...snapshot, sets: [...snapshot.sets], documents: {...snapshot.documents}, installed: {...snapshot.installed}, changing: {...snapshot.changing}};
    listeners.forEach((listener) => listener(snapshot));
  };
  const setInstalled = (set, installed) => {
    const key = String(set.id);
    if(!(key in snapshot.installed))
      return;
    snapshot.installed[key] = installed;
    const currentIndex = snapshot.sets.findIndex((item) => String(item.id) === key);
    if(currentIndex !== -1) {
      const installedDate = installed ? (backend.model.media.stickerSetDetails(set)?.installedDate || Date.now() / 1000 | 0) : undefined;
      snapshot.sets[currentIndex] = backend.model.media.withStickerSetInstalled(snapshot.sets[currentIndex], installedDate);
    }
    emit();
  };
  const onInstalled = (set) => setInstalled(set, true);
  const onDeleted = (set) => setInstalled(set, false);
  const unsubscribes = [
    options.eventSource?.on(BACKEND_EVENTS.STICKERS_INSTALLED, onInstalled),
    options.eventSource?.on(BACKEND_EVENTS.STICKERS_DELETED, onDeleted)
  ];

  const loadFullSets = async(sets, currentRequest) => {
    await Promise.all(sets.map(async(set) => {
      try {
        const full = await backend.stickers.getStickerSet(backend.model.input.stickerSetRef({kind: StickerSetRefKind.ID, stickerSet: set}));
        if(disposed || currentRequest !== requestId)
          return;
        const key = String(set.id);
        snapshot.documents[key] = full.documents.filter((document) => backend.model.media.isDocument(document));
        snapshot.installed[key] = !!backend.model.media.stickerSetDetails(full.set)?.installedDate;
        emit();
      } catch(error) {
        if(!disposed && currentRequest === requestId)
          options.onError?.(error);
      }
    }));
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async load(query = snapshot.query) {
      const currentRequest = ++requestId;
      const hasLoadedSets = snapshot.sets.length > 0;
      snapshot = {
        ...snapshot,
        status: hasLoadedSets ? snapshot.status : 'loading',
        isLoading: true,
        query
      };
      emit();
      try {
        const coveredSets = query ? await backend.stickers.searchStickerSets(query, false) : await backend.stickers.getFeaturedStickers();
        if(disposed || currentRequest !== requestId)
          return false;
        const sets = filterStickerSets(coveredSets, query);
        const nextDocuments = {};
        for(const set of sets) {
          const key = String(set.id);
          if(snapshot.documents[key]) {
            nextDocuments[key] = snapshot.documents[key];
          }
        }
        snapshot = {
          ...snapshot,
          status: sets.length ? 'ready' : 'empty',
          isLoading: false,
          sets,
          documents: nextDocuments,
          installed: Object.fromEntries(sets.map((set) => [String(set.id), !!backend.model.media.stickerSetDetails(set)?.installedDate]))
        };
        emit();
        void loadFullSets(sets, currentRequest);
        return true;
      } catch(error) {
        if(disposed || currentRequest !== requestId)
          return false;
        snapshot = {
          ...snapshot,
          status: hasLoadedSets ? snapshot.status : 'error',
          isLoading: false
        };
        emit();
        options.onError?.(error);
        return false;
      }
    },
    async toggle(set) {
      const key = String(set.id);
      if(disposed || snapshot.changing[key])
        return false;
      snapshot.changing[key] = true;
      emit();
      try {
        const full = await backend.stickers.getStickerSet(backend.model.input.stickerSetRef({kind: StickerSetRefKind.ID, stickerSet: set}));
        const changed = await backend.stickers.toggleStickerSet(full.set);
        if(disposed)
          return false;
        snapshot.changing[key] = false;
        if(changed)
          snapshot.installed[key] = !!backend.model.media.stickerSetDetails(full.set)?.installedDate;
        emit();
        return changed;
      } catch(error) {
        if(disposed)
          return false;
        snapshot.changing[key] = false;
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
      unsubscribes.forEach((unsubscribe) => unsubscribe?.());
      listeners.clear();
    }
  };
}
