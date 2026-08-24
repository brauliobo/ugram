var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import deferredPromise from '@helpers/cancellablePromise';
import { ApiFileManager } from '@appManagers/apiFileManager';
function makeManager({ getCacheContext, setCacheContextBlob, download }) {
    const manager = Object.create(ApiFileManager.prototype);
    manager.thumbsStorage = {
        getCacheContext,
        setCacheContextBlob
    };
    manager.downloadMedia = vi.fn(() => download);
    return manager;
}
describe('ApiFileManager object URLs', () => {
    it('re-reads the canonical context before concurrent downloads create a URL', () => __awaiter(void 0, void 0, void 0, function* () {
        const media = { _: 'document', id: 'concurrent' };
        const blob = new Blob(['downloaded']);
        const download = deferredPromise();
        let canonical;
        const getCacheContext = vi.fn(() => canonical || {
            downloaded: 0,
            type: '',
            url: ''
        });
        const setCacheContextBlob = vi.fn((media, type, blob) => {
            return canonical = {
                downloaded: blob.size,
                type,
                url: 'blob:test/concurrent'
            };
        });
        const manager = makeManager({
            download,
            getCacheContext,
            setCacheContextBlob
        });
        const first = manager.downloadMediaURL({ media });
        const second = manager.downloadMediaURL({ media });
        download.resolve(blob);
        yield expect(Promise.all([first, second])).resolves.toEqual([
            'blob:test/concurrent',
            'blob:test/concurrent'
        ]);
        expect(setCacheContextBlob).toHaveBeenCalledOnce();
    }));
});
