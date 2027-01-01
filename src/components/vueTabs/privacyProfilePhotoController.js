import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import subscribeToRootScopeEvent from '@lib/subscribeToRootScopeEvent';
import backend, {BACKEND_EVENTS} from '@backend';

function initialSnapshot() {
  return {
    error: undefined,
    fallback: undefined,
    isLoading: true,
    isRemoving: false,
    isUploading: false,
    uploadProgress: undefined
  };
}

export function createPrivacyProfilePhotoController(options) {
  const lifecycle = createAdapterLifecycle();
  const listeners = new Set();
  let loadGeneration = 0;
  let hasLoaded = false;
  let snapshot = initialSnapshot();

  function publish(patch) {
    if(lifecycle.disposed)
      return;
    snapshot = {...snapshot, ...patch};
    listeners.forEach((listener) => listener(snapshot));
  }

  async function refresh() {
    if(lifecycle.disposed || snapshot.isRemoving || snapshot.isUploading)
      return false;
    const generation = ++loadGeneration;
    if(!hasLoaded) {
      publish({error: undefined, isLoading: true});
    } else if(snapshot.error !== undefined) {
      publish({error: undefined});
    }
    try {
      const userFull = await backend.profile.getFull({peerId: options.myUserId.toPeerId(false)});
      if(lifecycle.disposed || generation !== loadGeneration)
        return false;
      hasLoaded = true;
      publish({
        error: undefined,
        fallback: backend.model.peer.profilePhotos(userFull)?.fallback,
        isLoading: false
      });
      return true;
    } catch(error) {
      if(lifecycle.disposed || generation !== loadGeneration)
        return false;
      publish({error, isLoading: false});
      options.onError?.(error);
      return false;
    }
  }

  function finishUpload(progress) {
    if(progress && progress !== snapshot.uploadProgress)
      return;
    publish({isUploading: false, uploadProgress: undefined});
  }

  function beginUpload(progress) {
    if(lifecycle.disposed || !progress)
      return false;
    loadGeneration++;
    publish({error: undefined, isLoading: false, isUploading: true, uploadProgress: progress});
    Promise.resolve(progress).catch((error) => {
      if(lifecycle.disposed || snapshot.uploadProgress !== progress)
        return;
      finishUpload(progress);
      if(error)
        (options.onUploadError || options.onError)?.(error);
    });
    return true;
  }

  function uploadCompleted() {
    if(lifecycle.disposed)
      return;
    finishUpload();
    void refresh();
  }

  function cancelUpload() {
    const progress = snapshot.uploadProgress;
    if(!progress)
      return false;
    progress.cancel?.();
    finishUpload(progress);
    return true;
  }

  async function removeFallback() {
    if(lifecycle.disposed || snapshot.isRemoving || snapshot.isUploading || !snapshot.fallback)
      return false;
    publish({error: undefined, isRemoving: true});
    try {
      await backend.profile.clearFallbackPhoto();
      if(lifecycle.disposed)
        return false;
      publish({fallback: undefined, isRemoving: false});
      void refresh();
      return true;
    } catch(error) {
      if(lifecycle.disposed)
        return false;
      publish({error, isRemoving: false});
      options.onError?.(error);
      return false;
    }
  }

  subscribeToRootScopeEvent(BACKEND_EVENTS.USER_FULL_UPDATE, (userId) => {
    if(userId === options.myUserId)
      void refresh();
  }, lifecycle, options.eventSource);

  return {
    beginUpload,
    cancelUpload,
    dispose() {
      if(lifecycle.disposed)
        return;
      loadGeneration++;
      cancelUpload();
      lifecycle.dispose();
      listeners.clear();
    },
    getSnapshot: () => snapshot,
    refresh,
    removeFallback,
    subscribe(listener) {
      if(lifecycle.disposed)
        return () => {};
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    uploadCompleted
  };
}
