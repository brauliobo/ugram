const noop = () => { };
export function createAdapterLifecycle() {
    let disposed = false;
    const cleanups = new Set();
    return {
        get disposed() {
            return disposed;
        },
        onDispose(cleanup) {
            if (disposed) {
                cleanup();
                return noop;
            }
            cleanups.add(cleanup);
            return () => {
                cleanups.delete(cleanup);
            };
        },
        dispose() {
            if (disposed) {
                return;
            }
            disposed = true;
            const pendingCleanups = [...cleanups];
            cleanups.clear();
            pendingCleanups.forEach((cleanup) => cleanup());
        }
    };
}
