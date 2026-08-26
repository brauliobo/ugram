import {describe, expect, it, vi} from 'vitest';
import {ApiFileManager} from '@appManagers/apiFileManager';

function makeManager() {
    const invokeApi = vi.fn((_method, _params, _options) => Promise.resolve({_: 'result'}));
    const manager = Object.create(ApiFileManager.prototype);
    manager.apiManager = {invokeApi};
    return {invokeApi, manager};
}

describe('ApiFileManager CDN transport wrappers', () => {
    it('requests encrypted CDN parts on the selected download DC', async() => {
        const {invokeApi, manager} = makeManager();
        const fileToken = new Uint8Array([1, 2]);
        await manager.getCdnFile({fileToken, offset: 1024, limit: 65536, dcId: 4});
        expect(invokeApi).toHaveBeenCalledWith('upload.getCdnFile', {
            file_token: fileToken,
            offset: 1024,
            limit: 65536
        }, {
            dcId: 4,
            fileDownload: true,
            floodMaxTimeout: undefined
        });
    });

    it('fetches CDN hashes and reupload hashes through the manager boundary', async() => {
        const {invokeApi, manager} = makeManager();
        const fileToken = new Uint8Array([3]);
        const requestToken = new Uint8Array([4]);
        await manager.getCdnFileHashes({fileToken, offset: 2048, dcId: 5});
        await manager.reuploadCdnFile({fileToken, requestToken, dcId: 2});
        expect(invokeApi).toHaveBeenNthCalledWith(1, 'upload.getCdnFileHashes', {
            file_token: fileToken,
            offset: 2048
        }, expect.objectContaining({dcId: 5, fileDownload: true}));
        expect(invokeApi).toHaveBeenNthCalledWith(2, 'upload.reuploadCdnFile', {
            file_token: fileToken,
            request_token: requestToken
        }, expect.objectContaining({dcId: 2, fileDownload: true}));
    });

    it('requests non-CDN file hashes with the same download routing', async() => {
        const {invokeApi, manager} = makeManager();
        const location = {_: 'inputFileLocation', volume_id: '1', local_id: 2, secret: '3'};
        await manager.getFileHashes({location, offset: 4096, dcId: 6});
        expect(invokeApi).toHaveBeenCalledWith('upload.getFileHashes', {
            location,
            offset: 4096
        }, expect.objectContaining({dcId: 6, fileDownload: true}));
    });
});
