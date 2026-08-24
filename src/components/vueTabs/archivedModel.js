var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
export function createArchivedController(options) {
    var _a;
    let disposed = false;
    let isReady = false;
    let isRestored = false;
    let dialogList;
    const previousFilterId = (_a = options.previousFilterId) !== null && _a !== void 0 ? _a : options.bridge.getCurrentFilterId();
    const restore = () => __awaiter(this, void 0, void 0, function* () {
        if (isRestored)
            return;
        isRestored = true;
        yield options.bridge.setActiveFilter(previousFilterId);
    });
    const getSnapshot = () => ({
        filterId: options.filterId,
        previousFilterId,
        isReady,
        isRestored
    });
    return {
        getSnapshot,
        open() {
            return __awaiter(this, void 0, void 0, function* () {
                dialogList = yield options.bridge.createDialogList(options.filterId);
                yield options.bridge.setActiveFilter(options.filterId);
                if (disposed) {
                    dialogList.destroy();
                }
                isReady = true;
                dialogList.clear();
                return dialogList;
            });
        },
        restore,
        dispose() {
            return __awaiter(this, void 0, void 0, function* () {
                if (disposed)
                    return;
                disposed = true;
                yield restore();
                dialogList === null || dialogList === void 0 ? void 0 : dialogList.destroy();
            });
        }
    };
}
