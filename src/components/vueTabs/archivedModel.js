export function createArchivedController(options) {
    var _a;
    let disposed = false;
    let isReady = false;
    let isRestored = false;
    let dialogList;
    let unsubscribe;
    const listeners = new Set();
    let itemCount = 0;
    const previousFilterId = (_a = options.previousFilterId) !== null && _a !== void 0 ? _a : options.bridge.getCurrentFilterId();
    const restore = async() => {
        if (isRestored)
            return;
        isRestored = true;
        await options.bridge.setActiveFilter(previousFilterId);
    };
    const getSnapshot = () => ({
        filterId: options.filterId,
        previousFilterId,
        isReady,
        isRestored,
        itemCount,
        isEmpty: isReady && itemCount === 0
    });
    const notify = () => listeners.forEach((listener) => listener(getSnapshot()));
    return {
        getSnapshot,
        subscribe(listener) {
            listeners.add(listener);
            listener(getSnapshot());
            return () => listeners.delete(listener);
        },
        async open() {
                dialogList = await options.bridge.createDialogList(options.filterId);
                unsubscribe = dialogList.subscribe === null || dialogList.subscribe === void 0 ? void 0 : dialogList.subscribe((count) => {
                    itemCount = count;
                    notify();
                });
                await options.bridge.setActiveFilter(options.filterId);
                if (disposed) {
                    dialogList.destroy();
                }
                isReady = true;
                dialogList.clear();
                notify();
                return dialogList;
            },
        restore,
        async dispose() {
                if (disposed)
                    return;
                disposed = true;
                unsubscribe === null || unsubscribe === void 0 ? void 0 : unsubscribe();
                listeners.clear();
                await restore();
                dialogList === null || dialogList === void 0 ? void 0 : dialogList.destroy();
            }
    };
}
