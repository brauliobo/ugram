import {createStoryMediaController} from '@components/stories/storyMediaController';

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

  const getSnapshot = () => ({
    index,
    total: stories.length,
    story: stories[index],
    caption: getCaption(stories[index]),
    loading,
    error,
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
