var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
const mocks = vi.hoisted(() => ({
    downloadMedia: vi.fn()
}));
vi.mock('@lib/appDownloadManager', () => ({
    default: {
        downloadMedia: mocks.downloadMedia
    }
}));
vi.mock('@environment/imageMimeTypesSupport', () => ({
    default: new Set(['image/jpeg', 'image/png', 'image/bmp', 'image/webp'])
}));
import copyMediaToClipboard, { canCopyMediaToClipboard } from '@helpers/copyMediaToClipboard';
class ClipboardItemMock {
    constructor(items) {
        this.items = items;
    }
}
ClipboardItemMock.supports = vi.fn(() => true);
describe('copyMediaToClipboard', () => {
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
    it('starts the clipboard write before the full-size download settles', () => __awaiter(void 0, void 0, void 0, function* () {
        let resolveDownload;
        const download = new Promise((resolve) => {
            resolveDownload = resolve;
        });
        const media = {
            _: 'document',
            id: '1',
            mime_type: 'image/png'
        };
        mocks.downloadMedia.mockReturnValue(download);
        const result = copyMediaToClipboard(media);
        expect(write).toHaveBeenCalledOnce();
        expect(write.mock.calls[0][0][0].items['image/png']).toBeInstanceOf(Promise);
        const blob = new Blob(['full-size'], { type: 'image/png' });
        resolveDownload(blob);
        yield expect(result).resolves.toBe(blob);
    }));
    it('downloads the largest photo size', () => __awaiter(void 0, void 0, void 0, function* () {
        const small = { _: 'photoSize', type: 'm', w: 320, h: 200, size: 10 };
        const full = { _: 'photoSize', type: 'y', w: 1280, h: 800, size: 100 };
        const media = {
            _: 'photo',
            id: '2',
            sizes: [small, full]
        };
        const blob = new Blob(['full-size'], { type: 'image/png' });
        mocks.downloadMedia.mockResolvedValue(blob);
        yield copyMediaToClipboard(media);
        expect(mocks.downloadMedia).toHaveBeenCalledWith({ media, thumb: full });
    }));
    it('rejects without escaping synchronously when starting the download throws', () => __awaiter(void 0, void 0, void 0, function* () {
        const error = new Error('download failed');
        const media = {
            _: 'document',
            id: '3',
            mime_type: 'image/png'
        };
        mocks.downloadMedia.mockImplementationOnce(() => {
            throw error;
        });
        const result = copyMediaToClipboard(media);
        expect(write).toHaveBeenCalledOnce();
        yield expect(result).rejects.toBe(error);
    }));
    it('only offers media types that can be written as clipboard images', () => {
        expect(canCopyMediaToClipboard({
            _: 'document',
            mime_type: 'video/mp4'
        })).toBe(false);
        ClipboardItemMock.supports.mockReturnValueOnce(false);
        expect(canCopyMediaToClipboard({
            _: 'document',
            mime_type: 'image/png'
        })).toBe(false);
    });
});
