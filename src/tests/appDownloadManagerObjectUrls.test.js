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
    getCacheContext: vi.fn()
}));
vi.mock('@lib/apiManagerProxy', () => ({
    default: {
        getCacheContext: mocks.getCacheContext
    }
}));
import { AppDownloadManager } from '@lib/appDownloadManager';
import {mockBackend} from '@/tests/helpers/mockBackend';
const makeDocument = (id) => ({
    _: 'document',
    pFlags: {},
    id,
    access_hash: '1',
    file_reference: new Uint8Array(),
    date: 0,
    mime_type: 'image/jpeg',
    size: 10,
    dc_id: 1,
    attributes: [],
    thumbs: []
});
function makeManager(downloadMediaURL) {
    const manager = new AppDownloadManager();
    manager.managers = ((__m) => { mockBackend({files: {...__m.apiFileManager}}); return __m; })({
        apiFileManager: {
            downloadMediaURL
        }
    });
    return manager;
}
describe('AppDownloadManager object URL cache', () => {
    afterEach(() => {
        vi.clearAllMocks();
    });
    it('drops a fulfilled object URL after mirror invalidation', () => __awaiter(void 0, void 0, void 0, function* () {
        const media = makeDocument('stale-url');
        const downloadMediaURL = vi.fn()
            .mockResolvedValueOnce('blob:test/previous')
            .mockResolvedValueOnce('blob:test/recreated');
        const manager = makeManager(downloadMediaURL);
        mocks.getCacheContext.mockReturnValue({ downloaded: 0, type: '', url: '' });
        const first = manager.downloadMediaURL({ media });
        yield expect(first).resolves.toBe('blob:test/previous');
        const recreated = manager.downloadMediaURL({ media });
        expect(recreated).not.toBe(first);
        yield expect(recreated).resolves.toBe('blob:test/recreated');
        expect(downloadMediaURL).toHaveBeenCalledTimes(2);
    }));
    it('keeps a fulfilled non-object URL without a thumb-cache entry', () => __awaiter(void 0, void 0, void 0, function* () {
        const media = makeDocument('stream-url');
        const downloadMediaURL = vi.fn().mockResolvedValue('stream/1');
        const manager = makeManager(downloadMediaURL);
        mocks.getCacheContext.mockReturnValue({
            downloaded: 0,
            type: '',
            url: ''
        });
        const first = manager.downloadMediaURL({ media });
        yield expect(first).resolves.toBe('stream/1');
        const second = manager.downloadMediaURL({ media });
        expect(second).toBe(first);
        expect(downloadMediaURL).toHaveBeenCalledOnce();
    }));
});
