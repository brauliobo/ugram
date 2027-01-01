import backend from '@backend';
export function createAdminStreamController({peerId, onError}) {
  let snapshot = {
    url: '',
    streamKey: '',
    isLoading: true,
    error: undefined
  };
  let disposed = false;
  const listeners = new Set();

  function emit() {
    for(const listener of listeners) {
      listener(snapshot);
    }
  }

  async function load() {
    snapshot = {...snapshot, isLoading: true, error: undefined};
    emit();
    try {
      const data = await backend.calls.getLivestreamCredentials({peerId});
      if(disposed) {
        return;
      }
      snapshot = {
        url: data.url,
        streamKey: data.key,
        isLoading: false,
        error: undefined
      };
      emit();
    } catch(error) {
      if(disposed) {
        return;
      }
      snapshot = {...snapshot, isLoading: false, error};
      emit();
      onError?.(error);
    }
  }

  return {
    getSnapshot() {
      return snapshot;
    },
    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot);
      return () => listeners.delete(listener);
    },
    load,
    dispose() {
      disposed = true;
      listeners.clear();
    }
  };
}
