var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
/**
 * Prevent spamming an async click handler
 */
export function wrapAsyncClickHandler(handler) {
    let isPending = false;
    return (...args) => __awaiter(this, void 0, void 0, function* () {
        if (isPending)
            return;
        try {
            isPending = true;
            yield handler(...args);
        }
        finally {
            isPending = false;
        }
    });
}
