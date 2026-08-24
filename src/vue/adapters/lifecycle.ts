export type AdapterCleanup = () => void;

export interface AdapterLifecycle {
  readonly disposed: boolean,
  onDispose(cleanup: AdapterCleanup): AdapterCleanup,
  dispose(): void
}

const noop: AdapterCleanup = () => {};

export function createAdapterLifecycle(): AdapterLifecycle {
  let disposed = false;
  const cleanups = new Set<AdapterCleanup>();

  return {
    get disposed() {
      return disposed;
    },

    onDispose(cleanup) {
      if(disposed) {
        cleanup();
        return noop;
      }

      cleanups.add(cleanup);

      return () => {
        cleanups.delete(cleanup);
      };
    },

    dispose() {
      if(disposed) {
        return;
      }

      disposed = true;
      const pendingCleanups = [...cleanups];
      cleanups.clear();
      pendingCleanups.forEach((cleanup) => cleanup());
    }
  };
}
