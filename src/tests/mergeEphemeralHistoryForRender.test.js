var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { describe, expect, it, vi } from 'vitest';
import mergeEphemeralHistoryForRender from '@components/chat/mergeEphemeralHistoryForRender';
describe('mergeEphemeralHistoryForRender', () => {
    it('adds the overlay to the same history array before rendering', () => __awaiter(void 0, void 0, void 0, function* () {
        const regular = { mid: 1 };
        const ephemeral = { mid: 2, ephemeralId: 2 };
        const history = [regular];
        const load = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return [ephemeral]; }));
        const result = yield mergeEphemeralHistoryForRender(history, true, load);
        expect(load).toHaveBeenCalledOnce();
        expect(result).toEqual([ephemeral]);
        expect(history).toEqual([regular, ephemeral]);
    }));
    it('leaves a history window without its bottom edge unchanged', () => __awaiter(void 0, void 0, void 0, function* () {
        const regular = { mid: 1 };
        const history = [regular];
        const load = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return [{ mid: 2, ephemeralId: 2 }]; }));
        const result = yield mergeEphemeralHistoryForRender(history, false, load);
        expect(load).not.toHaveBeenCalled();
        expect(result).toEqual([]);
        expect(history).toEqual([regular]);
    }));
});
