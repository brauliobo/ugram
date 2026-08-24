var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { recordPromise } from '@helpers/recordPromise';
export default function namedPromises(promises, log) {
    return __awaiter(this, void 0, void 0, function* () {
        //
        const result = {};
        yield Promise.all(Object.entries(promises).map((_a) => __awaiter(this, [_a], void 0, function* ([name, promise]) {
            log && recordPromise(promise, name, log);
            result[name] = yield promise;
        })));
        return result;
    });
}
