import {createStoryMediaController} from '@components/stories/storyMediaController';
import {getPeerDisplayName} from '@helpers/peerDisplayName';
import {toastNew} from '@components/toast';
import backend, {BACKEND_EVENTS} from '@backend';
import {MediaKind} from '@backend/model';

function getCaption(story, editedOverrides) {
  const override = story?.id !== undefined ? editedOverrides?.get(story.id) : undefined;
  const caption = override && override.caption !== undefined ? override.caption : story?.caption;
  if(typeof caption === 'string')
    return caption;
  return caption?.text || '';
}

function normalizeStoryEntry(entry) {
  if(typeof entry === 'number') {
    return {id: entry};
  }
  return entry;
}

function needsStoryHydration(story) {
  if(!story) {
    return false;
  }
  return backend.model.story.isSkipped(story) || !story.media;
}

function formatStoryTime(dateSec) {
  if(!dateSec || !Number.isFinite(Number(dateSec))) {
    return '';
  }
  try {
    return new Date(Number(dateSec) * 1000).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});
  } catch(_err) {
    return '';
  }
}

export function createStoryViewerController(options) {
  const stories = (options.stories || []).map(normalizeStoryEntry).filter(Boolean);
  const editedOverrides = new Map();
  const listeners = new Set();
  let index = Math.max(0, Math.min(options.index || 0, Math.max(0, stories.length - 1)));
  let mediaController;
  let mediaHost;
  let mediaGeneration = 0;
  let viewersGeneration = 0;
  let reactionsGeneration = 0;
  let disposed = false;
  let loading = false;
  let error;
  let isVideo = false;
  let muted = true;
  let paused = false;
  let authorName = '';
  let viewers = [];
  let viewersCount;
  let viewersLoading = false;
  let viewersError;
  let viewersVisible = false;
  let viewersStoryId;
  let viewersLoaded = false;
  let reactions = [];
  let reactionsCount;
  let reactionsLoading = false;
  let reactionsError;
  let reactionsVisible = false;
  let reactionsStoryId;
  let reactionsLoaded = false;

  const {peerId} = options;
  const offStory = backend.events.on(BACKEND_EVENTS.STORY_UPDATE, event => {
    if(event.peerId !== peerId) return;
    const at = stories.findIndex(item => item.id === event.story.id);
    if(at === -1) return;
    stories[at] = event.story;
    if(at === index) emit();
  });

  async function recordView(story, generation) {
    try {
      if(backend.model.story.isOut(story)) {
        const [count] = await backend.stories.getViewCounts(peerId, [story.id]);
        if(generation === mediaGeneration) {
          viewersCount = count;
          emit();
        }
      } else {
        await Promise.all([
          backend.stories.readStories(peerId, story.id),
          backend.model.peer.isChannel(backend.peers.peek(peerId)) && backend.stories.incrementStoryViews(peerId, [story.id])
        ]);
      }
    } catch {
      toastNew({langPackKey: 'Error.AnError'});
    }
  }

  const getSnapshot = () => ({
    peerId,
    index,
    total: stories.length,
    story: stories[index],
    authorName,
    timeLabel: formatStoryTime(stories[index]?.date),
    caption: getCaption(stories[index], editedOverrides),
    loading,
    error,
    isVideo,
    muted,
    paused,
    canViewers: backend.model.story.isOut(stories[index]),
    canEdit: backend.model.story.isOut(stories[index]),
    viewers,
    viewersCount,
    viewersLoading,
    viewersError,
    viewersVisible,
    reactions,
    reactionsCount,
    reactionsLoading,
    reactionsError,
    reactionsVisible,
    hasPrevious: index > 0,
    hasNext: index < stories.length - 1
  });

  if(options.peerId) {
    Promise.resolve(backend.peers.get(options.peerId)).then((peer) => {
      if(disposed || !peer) {
        return;
      }
      const nextName = getPeerDisplayName(peer, {fallback: ''});
      if(nextName && nextName !== authorName) {
        authorName = nextName;
        emit();
      }
    });
  }

  const emit = () => {
    if(disposed)
      return;
    const snapshot = getSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  };

  const disposeMedia = () => {
    ++mediaGeneration;
    mediaController?.dispose();
    mediaController = undefined;
    if(mediaHost)
      mediaHost.replaceChildren();
  };

  const resetViewers = () => {
    ++viewersGeneration;
    ++reactionsGeneration;
    viewers = [];
    viewersCount = undefined;
    viewersLoading = false;
    viewersError = undefined;
    viewersVisible = false;
    viewersStoryId = undefined;
    viewersLoaded = false;
    reactions = [];
    reactionsCount = undefined;
    reactionsLoading = false;
    reactionsError = undefined;
    reactionsVisible = false;
    reactionsStoryId = undefined;
    reactionsLoaded = false;
  };

  const describeViewer = async({peerId, date, reaction}) => {
    const peer = await backend.peers.get(peerId);
    return {peerId, date, reaction, title: getPeerDisplayName(peer, {fallback: String(peerId)})};
  };

  const loadViewers = async(force = false) => {
    const story = stories[index];
    if(!story || !options.peerId || (!force && viewersLoaded && viewersStoryId === story.id))
      return;
    const generation = ++viewersGeneration;
    const keepExisting = force && viewersLoaded && viewersStoryId === story.id;
    if(!keepExisting) {
      viewersLoading = true;
    }
    viewersError = undefined;
    emit();
    try {
      const result = await backend.stories.getStoryViewsList(
        options.peerId,
        story.id,
        50,
        '',
        undefined,
        undefined,
        true,
        false
      );
      if(disposed || generation !== viewersGeneration || stories[index]?.id !== story.id)
        return;
      const nextViewers = await Promise.all(result.views.map(describeViewer));
      if(disposed || generation !== viewersGeneration || stories[index]?.id !== story.id)
        return;
      viewers = nextViewers;
      viewersCount = result.count;
      viewersStoryId = story.id;
      viewersLoaded = true;
    }
    catch(nextError) {
      if(!disposed && generation === viewersGeneration && stories[index]?.id === story.id)
        viewersError = nextError;
    }
    finally {
      if(!disposed && generation === viewersGeneration) {
        viewersLoading = false;
        emit();
      }
    }
  };

  const loadReactions = async(force = false) => {
    const story = stories[index];
    if(!story || !options.peerId || (!force && reactionsLoaded && reactionsStoryId === story.id))
      return;
    const generation = ++reactionsGeneration;
    const keepExisting = force && reactionsLoaded && reactionsStoryId === story.id;
    if(!keepExisting) {
      reactionsLoading = true;
    }
    reactionsError = undefined;
    emit();
    try {
      const result = await backend.stories.getStoryReactionsList(
        options.peerId,
        story.id,
        50,
        undefined,
        '',
        false
      );
      if(disposed || generation !== reactionsGeneration || stories[index]?.id !== story.id)
        return;
      const nextReactions = await Promise.all(result.reactions.map(describeViewer));
      if(disposed || generation !== reactionsGeneration || stories[index]?.id !== story.id)
        return;
      reactions = nextReactions;
      reactionsCount = result.count;
      reactionsStoryId = story.id;
      reactionsLoaded = true;
    }
    catch(nextError) {
      if(!disposed && generation === reactionsGeneration && stories[index]?.id === story.id)
        reactionsError = nextError;
    }
    finally {
      if(!disposed && generation === reactionsGeneration) {
        reactionsLoading = false;
        emit();
      }
    }
  };

  const mountMedia = async() => {
    const generation = ++mediaGeneration;
    let story = stories[index];
    if(!story || !mediaHost) {
      disposeMedia();
      loading = false;
      isVideo = false;
      error = undefined;
      emit();
      return;
    }
    const storyId = story.id;
    loading = true;
    error = undefined;
    paused = false;
    isVideo = backend.model.media.kind(story.media) === MediaKind.DOCUMENT;
    emit();
    let nextController;
    try {
      // Hydrate storyItemSkipped (or ID-only entries) via MTProto before rendering media.
      if(needsStoryHydration(story) && options.peerId) {
        const [fetched] = await backend.stories.getByIds({peerId: options.peerId, storyIds: [storyId]});
        if(disposed || generation !== mediaGeneration || stories[index]?.id !== storyId || !mediaHost) {
          return;
        }
        if(!fetched || backend.model.story.isDeleted(fetched) || !fetched.media) {
          throw new Error('STORY_EXPIRED');
        }
        stories[index] = story = fetched;
        isVideo = backend.model.media.kind(story.media) === MediaKind.DOCUMENT;
        emit();
      }
      if(backend.model.story.liveStream(story)) {
        if(!backend.supports('calls.livestream')) throw new Error('Live stories unavailable');
        const {default: appImManager} = await import('@lib/appImManager');
        if(disposed || generation !== mediaGeneration) return;
        options.onClose();
        await appImManager.joinLiveStream(peerId, story);
        if(!backend.model.story.isOut(story)) await recordView(story, generation);
        return;
      }
      nextController = createStoryMediaController({
        peerId: options.peerId,
        storyItem: story,
        forViewer: true,
        muted,
        paused,
        middleware: options.middleware,
        containerProps: {class: 'story-viewer-media'}
      });
      await nextController.readyPromise;
      if(disposed || generation !== mediaGeneration || stories[index]?.id !== storyId || !mediaHost) {
        nextController.dispose();
        return;
      }
      const previousController = mediaController;
      mediaController = nextController;
      nextController = undefined;
      isVideo = Boolean(mediaController.isVideo || backend.model.media.kind(story.media) === MediaKind.DOCUMENT);
      mediaHost.replaceChildren(mediaController.container);
      previousController?.dispose();
      void recordView(story, generation);
    }
    catch(nextError) {
      nextController?.dispose();
      if(disposed || generation !== mediaGeneration || stories[index]?.id !== storyId)
        return;
      error = nextError;
    }
    finally {
      if(!disposed && generation === mediaGeneration) {
        loading = false;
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
    mount(host) {
      mediaHost = host;
      return mountMedia();
    },
    move(delta) {
      const nextIndex = index + delta;
      if(nextIndex < 0 || nextIndex >= stories.length || nextIndex === index)
        return false;
      index = nextIndex;
      resetViewers();
      void mountMedia();
      emit();
      return true;
    },
    close() {
      options.onClose?.();
    },
    handleKeydown(event) {
      if(event.key === 'Escape') {
        event.preventDefault();
        options.onClose?.();
      }
      else if(event.key === 'ArrowLeft') {
        event.preventDefault();
        this.move(-1);
      }
      else if(event.key === 'ArrowRight') {
        event.preventDefault();
        this.move(1);
      }
      else if(event.key === ' ' && isVideo) {
        event.preventDefault();
        this.togglePause();
      }
    },
    toggleMute() {
      muted = !muted;
      mediaController?.setMuted?.(muted);
      emit();
      return muted;
    },
    togglePause() {
      paused = !paused;
      mediaController?.setPaused?.(paused);
      emit();
      return paused;
    },
    retry() {
      return mountMedia();
    },
    toggleViewers() {
      if(!backend.model.story.isOut(stories[index]))
        return false;
      viewersVisible = !viewersVisible;
      if(viewersVisible)
        void loadViewers();
      emit();
      return true;
    },
    reloadViewers() {
      if(!viewersVisible)
        return false;
      void loadViewers(true);
      return true;
    },
    toggleReactions() {
      if(!backend.model.story.isOut(stories[index]))
        return false;
      reactionsVisible = !reactionsVisible;
      if(reactionsVisible)
        void loadReactions();
      emit();
      return true;
    },
    reloadReactions() {
      if(!reactionsVisible)
        return false;
      void loadReactions(true);
      return true;
    },
    edit() {
      const story = stories[index];
      if(!story || !backend.model.story.isOut(story) || !options.onEdit)
        return false;
      const override = story.id !== undefined ? editedOverrides.get(story.id) : undefined;
      const editPromise = override ? options.onEdit(story, override) : options.onEdit(story);
      Promise.resolve(editPromise).then((result) => {
        if(disposed || !result)
          return;
        if(story.id !== undefined) {
          editedOverrides.set(story.id, {
            caption: result.caption,
            privacyType: result.privacyType
          });
        }
        emit();
      });
      return true;
    },
    dispose() {
      if(disposed)
        return;
      disposed = true;
      offStory();
      disposeMedia();
      listeners.clear();
      mediaHost = undefined;
    }
  };
}
