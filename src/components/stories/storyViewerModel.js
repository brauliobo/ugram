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
    viewers,
    viewersCount,
    viewersLoading,
    viewersError,
    viewersVisible,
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
