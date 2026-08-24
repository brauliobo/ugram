var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
export class RequestSynchronizer {
    constructor() {
        this.ongoingRequests = new Map();
    }
    performRequest(key, requestFn) {
        return __awaiter(this, void 0, void 0, function* () {
            let request = this.ongoingRequests.get(key);
            if (!request)
                this.ongoingRequests.set(key, request = requestFn());
            const result = yield request;
            this.ongoingRequests.delete(key);
            return result;
        });
    }
}
