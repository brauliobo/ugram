var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { canWriteClipboardItem, copyTextToClipboard, writeClipboardItem } from '@helpers/clipboard';
class ClipboardItemMock {
    constructor(items) {
        this.items = items;
    }
}
ClipboardItemMock.supports = vi.fn(() => true);
describe('clipboard items', () => {
    let write;
    beforeEach(() => {
        vi.clearAllMocks();
        write = vi.fn((items) => items[0].items['image/png']);
        Object.defineProperty(window, 'ClipboardItem', {
            configurable: true,
            value: ClipboardItemMock
        });
        Object.defineProperty(window.navigator, 'clipboard', {
            configurable: true,
            value: { write }
        });
    });
    it('checks MIME support before offering clipboard item writing', () => {
        expect(canWriteClipboardItem('image/png')).toBe(true);
        ClipboardItemMock.supports.mockReturnValueOnce(false);
        expect(canWriteClipboardItem('image/png')).toBe(false);
    });
    it('starts writing a pending blob in the current user-activation tick', () => __awaiter(void 0, void 0, void 0, function* () {
        const blob = new Blob(['image'], { type: 'image/png' });
        const blobPromise = Promise.resolve(blob);
        const result = writeClipboardItem({ 'image/png': blobPromise });
        expect(write).toHaveBeenCalledOnce();
        expect(write.mock.calls[0][0][0].items['image/png']).toBe(blobPromise);
        yield expect(result).resolves.toBe(blob);
    }));
    it('uses the same clipboard item writer for HTML text', () => __awaiter(void 0, void 0, void 0, function* () {
        write.mockResolvedValueOnce(undefined);
        yield copyTextToClipboard('Text', '<b>Text</b>');
        const item = write.mock.calls[0][0][0];
        expect(item.items['text/plain']).toBeInstanceOf(Blob);
        expect(item.items['text/plain'].type).toBe('text/plain');
        expect(item.items['text/html']).toBeInstanceOf(Blob);
        expect(item.items['text/html'].type).toBe('text/html');
    }));
});
