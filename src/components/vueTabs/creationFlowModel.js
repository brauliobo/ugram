export function isCreationTextValid(value, maxLength, required = false) {
  const normalized = value.trim();
  return (!required || !!normalized) && [...value].length <= maxLength;
}

export function createCreationSubmitState(onError) {
  let disposed = false;
  let snapshot = {submitting: false, error: undefined};
  const listeners = new Set();

  function update(next) {
    snapshot = {...snapshot, ...next};
    if(!disposed)
      listeners.forEach((listener) => listener(snapshot));
  }

  return {
    get disposed() {
      return disposed;
    },
    get submitting() {
      return snapshot.submitting;
    },
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot);
      return () => listeners.delete(listener);
    },
    async run(action) {
      if(disposed || snapshot.submitting)
        return false;
      update({submitting: true, error: undefined});
      try {
        return await action();
      } catch(error) {
        if(!disposed) {
          update({error});
          onError?.(error);
        }
        return false;
      } finally {
        update({submitting: false});
      }
    },
    clearError() {
      update({error: undefined});
    },
    dispose() {
      disposed = true;
      listeners.clear();
    }
  };
}

export async function uploadCreationAvatar(editPhoto, peerId, payload, onError) {
  if(!payload)
    return;
  try {
    const inputFile = await payload.file();
    await editPhoto(peerId, inputFile);
  } catch(error) {
    onError?.(error);
  }
}
