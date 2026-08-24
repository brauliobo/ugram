var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
export function requestPersistentStorage() {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b, _c, _d;
        if (typeof navigator === 'undefined' || !((_a = navigator.storage) === null || _a === void 0 ? void 0 : _a.persist)) {
            return { persisted: false, newlyGranted: false };
        }
        const wasPersisted = (_d = yield ((_c = (_b = navigator.storage).persisted) === null || _c === void 0 ? void 0 : _c.call(_b))) !== null && _d !== void 0 ? _d : false;
        const persisted = wasPersisted || (yield navigator.storage.persist());
        return { persisted, newlyGranted: persisted && !wasPersisted };
    });
}
