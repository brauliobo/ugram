import {getStickerSetInputById} from '@lib/appManagers/utils/stickers/getStickerSetInput';
import {filterStickerSets} from '@components/vueTabs/stickersModel';

function createSnapshot() {
  return {status: 'loading', query: '', sets: [], documents: {}, installed: {}, changing: {}};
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
    const currentSet = snapshot.sets.find((item) => String(item.id) === key);
    if(currentSet) {
      if(installed)
        currentSet.installed_date = set.installed_date || Date.now() / 1000 | 0;
      else
        delete currentSet.installed_date;
    }
    emit();
  };
  const onInstalled = (set) => setInstalled(set, true);
  const onDeleted = (set) => setInstalled(set, false);
  options.eventSource?.addEventListener('stickers_installed', onInstalled);
  options.eventSource?.addEventListener('stickers_deleted', onDeleted);

  const loadFullSets = async(sets, currentRequest) => {
    await Promise.all(sets.map(async(set) => {
      try {
        const full = await options.manager.getStickerSet(getStickerSetInputById(set));
        if(disposed || currentRequest !== requestId)
          return;
        const key = String(set.id);
        snapshot.documents[key] = full.documents.filter((document) => document?._ === 'document');
        snapshot.installed[key] = !!full.set.installed_date;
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
      snapshot = {...snapshot, status: 'loading', query, sets: [], documents: {}, installed: {}};
      emit();
      try {
        const coveredSets = query ? await options.manager.searchStickerSets(query, false) : await options.manager.getFeaturedStickers();
        if(disposed || currentRequest !== requestId)
          return false;
        const sets = filterStickerSets(coveredSets, query);
        snapshot = {...snapshot, status: sets.length ? 'ready' : 'empty', sets, installed: Object.fromEntries(sets.map((set) => [String(set.id), !!set.installed_date]))};
        emit();
        void loadFullSets(sets, currentRequest);
        return true;
      } catch(error) {
        if(disposed || currentRequest !== requestId)
          return false;
        snapshot = {...snapshot, status: 'error'};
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
        const full = await options.manager.getStickerSet(getStickerSetInputById(set));
        const changed = await options.manager.toggleStickerSet(full.set);
        if(disposed)
          return false;
        snapshot.changing[key] = false;
        if(changed)
          snapshot.installed[key] = !!full.set.installed_date;
        emit();
        return changed;
      } catch(error) {
        if(disposed)
          return false;
        snapshot.changing[key] = false;
        snapshot.status = 'error';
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
