import {createStoryMediaController} from '@components/stories/storyMediaController';
import rootScope from '@lib/rootScope';

function getCaption(story) {
  const caption = story?.caption;
  if(typeof caption === 'string')
    return caption;
  return caption?.text || '';
}

export function createStoryViewerController(options) {
  const stories = options.stories || [];
  const listeners = new Set();
  let index = Math.max(0, Math.min(options.index || 0, stories.length - 1));
  let mediaController;
  let mediaHost;
  let disposed = false;
  let loading = false;
  let error;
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

  const getViewerTitle = (peer, userId) => {
    if(!peer)
      return String(userId);
    if(peer._ === 'user')
      return [peer.first_name, peer.last_name].filter(Boolean).join(' ') || peer.username || String(userId);
    return peer.title || String(userId);
  };

  const getSnapshot = () => ({
    index,
    total: stories.length,
    story: stories[index],
    caption: getCaption(stories[index]),
    loading,
    error,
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

  const emit = () => {
    if(disposed)
      return;
    const snapshot = getSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  };

  const disposeMedia = () => {
    mediaController?.dispose();
    mediaController = undefined;
    if(mediaHost)
      mediaHost.replaceChildren();
  };

  const resetViewers = () => {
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
    viewersLoading = true;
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
      if(disposed || stories[index]?.id !== story.id)
        return;
      viewers = await Promise.all(result.views.map(async(view) => {
        const userId = view.user_id;
        const peerId = userId?.toPeerId ? userId.toPeerId(false) : undefined;
        const peer = peerId ? await managers.appPeersManager.getPeer(peerId) : undefined;
        return {
          date: view.date,
          peerId,
          reaction: view.reaction,
          title: getViewerTitle(peer, userId)
        };
      }));
      viewersCount = result.count;
      viewersStoryId = story.id;
      viewersLoaded = true;
    }
    catch(nextError) {
      if(!disposed)
        viewersError = nextError;
    }
    finally {
      if(!disposed) {
        viewersLoading = false;
        emit();
      }
    }
  };

  const loadReactions = async(force = false) => {
    const story = stories[index];
    if(!story || !options.peerId || (!force && reactionsLoaded && reactionsStoryId === story.id))
      return;
    reactionsLoading = true;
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
      if(disposed || stories[index]?.id !== story.id)
        return;
      reactions = await Promise.all((result.reactions || []).map(async(reaction) => {
        const userId = reaction.user_id;
        const peerId = userId?.toPeerId ? userId.toPeerId(false) : undefined;
        const peer = peerId ? await managers.appPeersManager.getPeer(peerId) : undefined;
        return {
          date: reaction.date,
          peerId,
          reaction: reaction.reaction,
          title: getViewerTitle(peer, userId)
        };
      }));
      reactionsCount = result.count;
      reactionsStoryId = story.id;
      reactionsLoaded = true;
    }
    catch(nextError) {
      if(!disposed)
        reactionsError = nextError;
    }
    finally {
      if(!disposed) {
        reactionsLoading = false;
        emit();
      }
    }
  };

  const mountMedia = async() => {
    disposeMedia();
    const story = stories[index];
    if(!story || !mediaHost)
      return;
    loading = true;
    error = undefined;
    emit();
    try {
      mediaController = createStoryMediaController({
        peerId: options.peerId,
        storyItem: story,
        forViewer: true,
        middleware: options.middleware,
        containerProps: {class: 'story-viewer-media'}
      });
      mediaHost.append(mediaController.container);
      await mediaController.readyPromise;
    }
    catch(nextError) {
      if(!disposed)
        error = nextError;
    }
    finally {
      if(!disposed) {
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
