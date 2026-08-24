var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import ListLoader from '@helpers/listLoader';
describe('ListLoader', () => {
    test('skips holes instead of passing them to processItem', () => __awaiter(void 0, void 0, void 0, function* () {
        const processed = [];
        const loader = new ListLoader({
            loadCount: 10,
            loadMore: () => __awaiter(void 0, void 0, void 0, function* () { return ({ count: 3, items: [{ mid: 1 }, undefined, { mid: 3 }] }); }),
            processItem: (item) => {
                processed.push(item.mid);
                return item;
            }
        });
        yield loader.load(true);
        expect(processed).toEqual([1, 3]);
        expect(loader.next).toEqual([{ mid: 1 }, { mid: 3 }]);
    }));
    test('skips holes without processItem too', () => __awaiter(void 0, void 0, void 0, function* () {
        const loader = new ListLoader({
            loadCount: 10,
            loadMore: () => __awaiter(void 0, void 0, void 0, function* () { return ({ count: 2, items: [undefined, { mid: 2 }] }); })
        });
        yield loader.load(true);
        expect(loader.next).toEqual([{ mid: 2 }]);
    }));
});
