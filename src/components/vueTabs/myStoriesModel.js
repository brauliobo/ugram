import backend, {BACKEND_EVENTS} from '@backend';
import {StoryRight} from '@backend/model';

const PAGE_SIZE = 30;

function sortStories(stories, isArchive) {
  return stories.slice().sort((left, right) => {
    if(!isArchive) {
      const leftPinned = left.pinnedIndex;
      const rightPinned = right.pinnedIndex;
      if(leftPinned !== undefined || rightPinned !== undefined) {
        if(leftPinned === undefined)
          return 1;
        if(rightPinned === undefined)
          return -1;
        return leftPinned - rightPinned;
      }
    }
    return right.id - left.id;
  });
}

function uniqueStories(stories) {
  return [...new Map(stories.map((story) => [story.id, story])).values()];
}

export function createMyStoriesController(options) {
  const payload = options.payload || {};
  const peerId = options.peerId;
  const events = options.events;
  const isArchive = !!payload.isArchive;
  const listeners = new Set();
  const selected = new Set();
  const eventCleanups = [];
  let disposed = false;
  let requestGeneration = 0;
  let started = false;
  let items = [];
  let count;
  let status = 'loading';
  let error;
  let loadingMore = false;
  let selecting = false;
  let pendingAction = false;
  let selectionGeneration = 0;
  let canPin = false;
  let canDelete = false;
  let albums = [];
  let albumsLoading = false;
  let albumsError;
  let albumsReordering = false;
  let albumsGeneration = 0;
  let archiveCaption = isArchive && !payload.chatId ? 'ProfileStoriesArchiveHint' : undefined;

  const getSnapshot = () => ({
    isArchive,
    chatId: payload.chatId,
    archiveCaption,
    status,
    error,
    items,
    count,
    countKnown: count !== undefined,
    isReady: status === 'success' || status === 'empty',
    isEmpty: status === 'empty',
    hasMore: count !== undefined && items.length < count,
    loadingMore,
    selecting,
    selectedIds: [...selected],
    selectedCount: selected.size,
    canPin,
    canDelete,
    albums,
    canManageAlbums: !isArchive && backend.model.story.hasRights(
      backend.peers.peek(peerId), undefined, StoryRight.PIN, backend.session.peekMyId()
    ),
    albumsLoading,
    albumsError,
    albumsReordering,
    pendingAction
  });

  const emit = () => {
    if(disposed)
      return;
    const snapshot = getSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  };

  const setItems = (nextItems, nextCount = count) => {
    const previousItems = new Map(items.map((story) => [story.id, story]));
    items = sortStories(uniqueStories(nextItems).map((story) => {
      const previous = previousItems.get(story.id);
      return {
        ...story,
        previewUrl: story.previewUrl || previous?.previewUrl,
        previewPending: story.previewPending || previous?.previewPending
      };
    }), isArchive);
    count = Math.max(nextCount === undefined ? items.length : nextCount, items.length);
    for(const id of selected) {
      if(!items.some((story) => story.id === id))
        selected.delete(id);
    }
    if(!selected.size)
      selecting = false;
    status = items.length ? 'success' : 'empty';
    error = undefined;
  };

  const resolvePeer = () => backend.peers.peek(peerId) || backend.peers.get(peerId);

  const updateSelectionCapabilities = async() => {
    const generation = ++selectionGeneration;
    const ids = [...selected];
    if(!ids.length) {
      canPin = false;
      canDelete = false;
      emit();
      return;
    }
    const peer = await resolvePeer();
    if(disposed || generation !== selectionGeneration)
      return;
    const capabilities = backend.model.story.canModify(selectedStories(), peer, backend.session.peekMyId());
    canPin = !capabilities.cantPin;
    canDelete = !capabilities.cantDelete;
    emit();
  };

  const loadPreviews = (stories) => {
    if(!options.resolvePreview)
      return;
    for(const story of stories) {
      if(story.previewUrl || story.previewPending)
        continue;
      story.previewPending = true;
      Promise.resolve(options.resolvePreview(story)).then((url) => {
        if(disposed)
          return;
        story.previewPending = false;
        story.previewUrl = url;
        emit();
      }, () => {
        if(disposed)
          return;
        story.previewPending = false;
        emit();
      });
    }
  };

  const load = async (append = false) => {
    if(disposed || loadingMore || (append && count !== undefined && items.length >= count))
      return false;
    const generation = ++requestGeneration;
    if(append)
      loadingMore = true;
    else {
      status = 'loading';
      error = undefined;
    }
    emit();
    try {
      const offsetId = append && items.length ? items[items.length - 1].id : 0;
      const result = await (isArchive ?
        backend.stories.getStoriesArchive({peerId, limit: PAGE_SIZE, offsetId}) :
        backend.stories.getPinnedStories({peerId, limit: PAGE_SIZE, offsetId}));
      if(disposed || generation !== requestGeneration)
        return false;
      const nextItems = append ? items.concat(result.stories) : result.stories;
      setItems(nextItems, result.count);
      const loadedIds = new Set(result.stories.map((story) => story.id));
      loadPreviews(items.filter((story) => loadedIds.has(story.id)));
      return true;
    }
    catch(nextError) {
      if(disposed || generation !== requestGeneration)
        return false;
      error = nextError;
      if(!append)
        status = 'error';
      return false;
    }
    finally {
      if(!disposed && generation === requestGeneration) {
        loadingMore = false;
        emit();
      }
    }
  };

  const loadAlbums = async() => {
    if(disposed || isArchive || albumsLoading)
      return false;
    const generation = ++albumsGeneration;
    albumsLoading = true;
    albumsError = undefined;
    emit();
    try {
      albums = await backend.stories.getAlbums(peerId);
      if(disposed || generation !== albumsGeneration)
        return false;
      return true;
    }
    catch(nextError) {
      if(disposed || generation !== albumsGeneration)
        return false;
      albumsError = nextError;
      return false;
    }
    finally {
      if(!disposed && generation === albumsGeneration) {
        albumsLoading = false;
        emit();
      }
    }
  };

  const moveAlbumBefore = async(albumId, targetId) => {
    if(disposed || isArchive || albumsReordering || albumId === targetId)
      return false;
    const sourceIndex = albums.findIndex((album) => backend.model.story.albumId(album) === albumId);
    const targetIndex = albums.findIndex((album) => backend.model.story.albumId(album) === targetId);
    if(sourceIndex === -1 || targetIndex === -1)
      return false;
    const previous = albums.slice();
    const next = albums.slice();
    const [moved] = next.splice(sourceIndex, 1);
    next.splice(next.findIndex((album) => backend.model.story.albumId(album) === targetId), 0, moved);
    albums = next;
    albumsReordering = true;
    emit();
    try {
      await backend.stories.reorderAlbums(peerId, next.map((album) => backend.model.story.albumId(album)));
      return true;
    }
    catch(nextError) {
      albums = previous;
      albumsError = nextError;
      return false;
    }
    finally {
      if(!disposed) {
        albumsReordering = false;
        emit();
      }
    }
  };

  const reconcileStory = ({peerId: eventPeerId, story, modifiedPinned, modifiedPinnedToTop}, isNew = false) => {
    if(disposed || eventPeerId !== peerId || !story)
      return;
    const index = items.findIndex((item) => item.id === story.id);
    const belongs = isArchive ? !backend.model.story.isPinned(story) : backend.model.story.isPinned(story);
    let changed = index !== -1;
    if(modifiedPinned && !belongs) {
      if(index !== -1) {
        items = items.filter((item) => item.id !== story.id);
        count = Math.max(0, (count || items.length + 1) - 1);
        selected.delete(story.id);
      }
    }
    else if(index !== -1) {
      items = items.map((item) => item.id === story.id ? story : item);
    }
    else if(belongs && (isNew || modifiedPinned)) {
      items = items.concat(story);
      count = (count || 0) + 1;
      changed = true;
    }
    if(modifiedPinnedToTop || modifiedPinned || changed) {
      setItems(items, count);
      if(index === -1 && belongs)
        loadPreviews(items.filter((item) => item.id === story.id));
      emit();
    }
  };

  const deleteStory = ({peerId: eventPeerId, id}) => {
    if(disposed || eventPeerId !== peerId || !items.some((story) => story.id === id))
      return;
    items = items.filter((story) => story.id !== id);
    count = Math.max(0, (count || items.length + 1) - 1);
    selected.delete(id);
    setItems(items, count);
    emit();
  };

  const addEvent = (name, listener) => {
    if(!events)
      return;
    eventCleanups.push(events.on(name, listener));
  };

  const selectedStories = () => items.filter((story) => selected.has(story.id));
  const can = async(right, stories = selectedStories()) => {
    if(!stories.length)
      return false;
    const peer = await resolvePeer();
    const myId = backend.session.peekMyId();
    return stories.every((story) => backend.model.story.hasRights(peer, story, right, myId));
  };
  const runMutation = async (right, mutation) => {
    const stories = selectedStories();
    if(!await can(right, stories))
      return false;
    pendingAction = true;
    emit();
    try {
      await mutation(stories.map((story) => story.id), stories);
      selected.clear();
      selecting = false;
      ++selectionGeneration;
      canPin = false;
      canDelete = false;
      return true;
    }
    finally {
      if(!disposed) {
        pendingAction = false;
        emit();
      }
    }
  };

  return {
    getSnapshot,
    subscribe(listener) {
      listeners.add(listener);
      listener(getSnapshot());
      return () => listeners.delete(listener);
    },
    async start() {
      if(started)
        return;
      started = true;
      addEvent(BACKEND_EVENTS.STORY_UPDATE, reconcileStory);
      addEvent(BACKEND_EVENTS.STORY_NEW, event => reconcileStory(event, true));
      addEvent(BACKEND_EVENTS.STORY_DELETED, deleteStory);
      addEvent(BACKEND_EVENTS.STORY_ALBUMS_CHANGED, event => {
        if(event.peerId !== peerId) return;
        albums = event.albums;
        emit();
      });
      addEvent(BACKEND_EVENTS.STORY_ALBUMS_REORDERED, ({peerId: eventPeerId, order}) => {
        if(eventPeerId !== peerId || !Array.isArray(order))
          return;
        const byId = new Map(albums.map((album) => [backend.model.story.albumId(album), album]));
        albums = order.map((albumId) => byId.get(albumId)).filter(Boolean);
        emit();
      });
      void loadAlbums();
      return load();
    },
    retry() {
      return load();
    },
    loadMore() {
      return load(true);
    },
    setArchiveCaption(caption) {
      archiveCaption = caption;
      emit();
    },
    beginSelection(id) {
      selecting = true;
      if(id !== undefined)
        selected.add(id);
      emit();
      void updateSelectionCapabilities();
    },
    toggleSelection(id) {
      selecting = true;
      if(selected.has(id))
        selected.delete(id);
      else
        selected.add(id);
      emit();
      void updateSelectionCapabilities();
    },
    selectAll() {
      selecting = true;
      items.forEach((story) => selected.add(story.id));
      emit();
      void updateSelectionCapabilities();
    },
    clearSelection() {
      selected.clear();
      selecting = false;
      ++selectionGeneration;
      canPin = false;
      canDelete = false;
      emit();
    },
    moveSelected() {
      return runMutation(StoryRight.PIN, (ids) => backend.stories.togglePinnedStory(peerId, ids, isArchive));
    },
    pinSelected(pin = true) {
      return runMutation(StoryRight.PIN, (ids) => backend.stories.toggleStoryPinnedToTop(peerId, ids, pin));
    },
    async deleteSelected(confirmDelete) {
      const stories = selectedStories();
      if(!await can(StoryRight.DELETE, stories) || !await confirmDelete(stories.length))
        return false;
      return runMutation(StoryRight.DELETE, (ids) => backend.stories.deleteStories(peerId, ids));
    },
    openStory(id, target) {
      const index = items.findIndex((story) => story.id === id);
      if(index === -1)
        return;
      return options.openStory({peerId, id, stories: items.slice(), index, count, target});
    },
    async openAlbum(albumId, target) {
      if(disposed || !options.openStory)
        return false;
      const result = await backend.stories.getAlbumStories(peerId, albumId, PAGE_SIZE, 0);
      if(disposed || !result?.stories?.length)
        return false;
      options.openStory({peerId, stories: result.stories, index: 0, count: result.count, target});
      return true;
    },
    async saveAlbum({albumId, title}) {
      const storyIds = [...selected];
      if(albumId === undefined) await backend.stories.createAlbum({peerId, title, storyIds});
      else if(title) await backend.stories.updateAlbum({peerId, albumId, title});
      else {
        await backend.stories.updateAlbum({peerId, albumId, addStories: storyIds});
      }
      this.clearSelection();
    },
    deleteAlbum(albumId) {
      return backend.stories.deleteAlbum(peerId, albumId);
    },
    moveAlbumBefore,
    dispose() {
      disposed = true;
      ++requestGeneration;
      ++albumsGeneration;
      eventCleanups.splice(0).forEach((cleanup) => cleanup());
      listeners.clear();
      selected.clear();
    }
  };
}
