export function createMediaEditorStickerController(options) {
  const listeners = new Set();
  const elementCleanups = new Map();
  const requests = new Set();
  let disposed = false;
  let activeSearch;
  let searchGeneration = 0;
  let state = {
    activeSet: 'recent',
    error: undefined,
    filtered: undefined,
    loading: false,
    query: '',
    recent: [],
    sections: [],
    sets: []
  };

  const snapshot = () => ({...state, recent: [...state.recent], sections: [...state.sections], sets: [...state.sets]});
  const notify = () => {
    if(disposed) return;
    const next = snapshot();
    listeners.forEach(listener => listener(next));
  };
  const run = async callback => {
    const abortController = new AbortController();
    requests.add(abortController);
    try {
      return await callback(abortController.signal);
    } finally {
      requests.delete(abortController);
    }
  };
  const bind = (element, value, renderer) => {
    if(disposed || !element || !renderer) return () => {};
    elementCleanups.get(element)?.();
    const cleanup = renderer(element, value) || (() => {});
    elementCleanups.set(element, cleanup);
    return () => {
      if(elementCleanups.get(element) !== cleanup) return;
      cleanup();
      elementCleanups.delete(element);
    };
  };

  const controller = {
    getState: snapshot,
    subscribe(listener) {
      if(disposed) return () => {};
      listeners.add(listener);
      listener(snapshot());
      return () => listeners.delete(listener);
    },
    async start() {
      if(disposed || state.loading) return false;
      state = {...state, error: undefined, loading: true};
      notify();
      try {
        const [recent, result] = await Promise.all([
          run(signal => options.loadRecent({signal})),
          run(signal => options.loadSets({signal}))
        ]);
        if(disposed) return false;
        state = {...state, loading: false, recent: recent || [], sets: result?.sets || result || []};
        notify();
        return true;
      } catch(error) {
        if(disposed) return false;
        state = {...state, error, loading: false};
        notify();
        return false;
      }
    },
    async loadSet(set) {
      if(disposed || state.sections.some(section => section.id === String(set.id))) return false;
      const result = await run(signal => options.loadSet(set, {signal}));
      if(disposed) return false;
      state = {...state, sections: [...state.sections, {
        documents: result?.documents || [],
        id: String(set.id),
        title: set.title
      }]};
      notify();
      return true;
    },
    async search(query = '', group) {
      const generation = ++searchGeneration;
      activeSearch?.abort();
      const request = new AbortController();
      activeSearch = request;
      state = {...state, query};
      notify();
      let filtered;
      try {
        if(query) filtered = await options.search(query, {signal: request.signal});
        else if(group) filtered = await options.loadGroup(group, {signal: request.signal});
      } catch(error) {
        if(request.signal.aborted) return false;
        throw error;
      }
      if(disposed || generation !== searchGeneration) return false;
      state = {...state, filtered: query || group ? filtered || [] : undefined};
      notify();
      return true;
    },
    selectSet(id) {
      if(disposed) return false;
      state = {...state, activeSet: String(id)};
      notify();
      return true;
    },
    add(sticker) {
      return !disposed && options.sceneController.addSticker(sticker);
    },
    bindSticker(element, sticker) {
      return bind(element, sticker, options.renderSticker);
    },
    bindThumb(element, set) {
      return bind(element, set, options.renderThumb);
    },
    dispose() {
      if(disposed) return;
      disposed = true;
      searchGeneration++;
      requests.forEach(request => request.abort());
      activeSearch?.abort();
      requests.clear();
      elementCleanups.forEach(cleanup => cleanup());
      elementCleanups.clear();
      listeners.clear();
    }
  };

  return controller;
}
