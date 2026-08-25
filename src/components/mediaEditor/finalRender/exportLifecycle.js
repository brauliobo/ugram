import noop from '@helpers/noop';

export const EXPORT_CANCELED = Symbol('media-editor-export-canceled');

export function createExportLifecycle() {
  const cleanups = new Set();
  let canceled = false;
  let cleaned = false;
  let rejectCancellation;
  const cancellation = new Promise((_, reject) => rejectCancellation = reject);
  cancellation.catch(noop);

  function runCleanup(callback) {
    try {
      callback();
    } catch(error) {
      console.error(error);
    }
  }

  function cleanup() {
    if(cleaned) return;
    cleaned = true;
    [...cleanups].reverse().forEach(runCleanup);
    cleanups.clear();
  }

  return {
    addCleanup(callback) {
      if(cleaned) {
        runCleanup(callback);
        return noop;
      }
      cleanups.add(callback);
      return () => cleanups.delete(callback);
    },
    cancel() {
      if(canceled) return;
      canceled = true;
      rejectCancellation(EXPORT_CANCELED);
      cleanup();
    },
    cleanup,
    isCanceled: () => canceled,
    race(promise) {
      return Promise.race([promise, cancellation]);
    },
    throwIfCanceled() {
      if(canceled) throw EXPORT_CANCELED;
    }
  };
}
