import {createStoryMediaController} from '@components/stories/storyMediaController';
import {getPeerDisplayName} from '@helpers/peerDisplayName';
import rootScope from '@lib/rootScope';

function getCaption(story) {
  const caption = story?.caption;
  if(typeof caption === 'string')
    return caption;
  return caption?.text || '';
}

function normalizeStoryEntry(entry) {
  if(typeof entry === 'number') {
    return {_: 'storyItemSkipped', id: entry};
  }
  return entry;
}

function needsStoryHydration(story) {
  if(!story) {
    return false;
  }
  return story._ === 'storyItemSkipped' || !story.media;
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
  const managers = options.managers || rootScope.managers;

  const getSnapshot = () => ({
    index,
    total: stories.length,
    story: stories[index],
    authorName,
    timeLabel: formatStoryTime(stories[index]?.date),
    caption: getCaption(stories[index]),
    loading,
    error,
    isVideo,
    muted,
    paused,
    canViewers: !!stories[index]?.pFlags?.out,
    canEdit: !!stories[index]?.pFlags?.out,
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

  if(options.peerId && managers?.appPeersManager?.getPeer) {
    Promise.resolve(managers.appPeersManager.getPeer(options.peerId)).then((peer) => {
      if(disposed || !peer) {
        return;
      }
      const nextName = getPeerDisplayName(peer, {fallback: ''});
      if(nextName && nextName !== authorName) {
        authorName = nextName;
        emit();
      }
    }).catch(() => {});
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
      const result = await managers.appStoriesManager.getStoryViewsList(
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
      const nextViewers = await Promise.all(result.views.map(async(view) => {
        const userId = view.user_id;
        const peerId = userId?.toPeerId ? userId.toPeerId(false) : undefined;
        const peer = peerId ? await managers.appPeersManager.getPeer(peerId) : undefined;
        return {
          date: view.date,
          peerId,
          reaction: view.reaction,
          title: getPeerDisplayName(peer, {fallback: String(userId)})
        };
      }));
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
      const result = await managers.appStoriesManager.getStoryReactionsList(
        options.peerId,
        story.id,
        50,
        undefined,
        '',
        false
      );
      if(disposed || generation !== reactionsGeneration || stories[index]?.id !== story.id)
        return;
      const nextReactions = await Promise.all((result.reactions || []).map(async(reaction) => {
        const userId = reaction.user_id;
        const peerId = userId?.toPeerId ? userId.toPeerId(false) : undefined;
        const peer = peerId ? await managers.appPeersManager.getPeer(peerId) : undefined;
        return {
          date: reaction.date,
          peerId,
          reaction: reaction.reaction,
          title: getPeerDisplayName(peer, {fallback: String(userId)})
        };
      }));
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
    isVideo = story.media?._ === 'messageMediaDocument';
    emit();
    let nextController;
    try {
      // Hydrate storyItemSkipped (or ID-only entries) via MTProto before rendering media.
      if(needsStoryHydration(story) && options.peerId && typeof managers?.appStoriesManager?.getStoryById === 'function') {
        const fetched = await managers.appStoriesManager.getStoryById(options.peerId, storyId);
        if(disposed || generation !== mediaGeneration || stories[index]?.id !== storyId || !mediaHost) {
          return;
        }
        if(!fetched || fetched._ === 'storyItemDeleted' || !fetched.media) {
          throw new Error('STORY_EXPIRED');
        }
        stories[index] = story = fetched;
        isVideo = story.media?._ === 'messageMediaDocument';
        emit();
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
      isVideo = Boolean(mediaController.isVideo || story.media?._ === 'messageMediaDocument');
      mediaHost.replaceChildren(mediaController.container);
      previousController?.dispose();
      if(options.peerId && storyId && !story.pFlags?.out && typeof managers?.appStoriesManager?.readStories === 'function') {
        Promise.resolve(managers.appStoriesManager.readStories(options.peerId, storyId)).catch(() => {});
      }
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
      if(!stories[index]?.pFlags?.out)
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
      if(!stories[index]?.pFlags?.out)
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
      if(!story || !story.pFlags?.out || !options.onEdit)
        return false;
      Promise.resolve(options.onEdit(story)).then((result) => {
        if(disposed || !result)
          return;
        story.caption = result.caption;
        story.privacy = result.privacyRules;
        story.pFlags = {
          ...story.pFlags,
          public: result.privacyType === 'everyone' || undefined,
          contacts: result.privacyType === 'contacts' || undefined,
          close_friends: result.privacyType === 'close_friends' || undefined,
          selected_contacts: undefined
        };
        emit();
      }).catch(() => {});
      return true;
    },
    dispose() {
      if(disposed)
        return;
      disposed = true;
      disposeMedia();
      listeners.clear();
      mediaHost = undefined;
    }
  };
}
