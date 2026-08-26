import {describe, expect, it, vi} from 'vitest';
import {AppDocsManager} from '@appManagers/appDocsManager';

describe('AppDocsManager document lookup', () => {
    it('looks up a document by content hash and stores the result', async() => {
        const document = {_: 'document', id: 42, attributes: []};
        const invokeApiSingleProcess = vi.fn(({processResult}) => Promise.resolve(processResult(document)));
        const saveDoc = vi.fn((value, context) => ({value, context}));
        const manager = new AppDocsManager();
        Object.assign(manager, {
            apiManager: {invokeApiSingleProcess},
            saveDoc
        });
        const sha256 = new Uint8Array([1, 2, 3]);

        const result = await manager.getDocumentByHash({
            sha256,
            size: 123,
            mimeType: 'image/png'
        });

        expect(invokeApiSingleProcess).toHaveBeenCalledWith(expect.objectContaining({
            method: 'messages.getDocumentByHash',
            params: {sha256, size: 123, mime_type: 'image/png'}
        }));
        expect(saveDoc).toHaveBeenCalledWith(document, {type: 'documentByHash'});
        expect(result).toEqual({value: document, context: {type: 'documentByHash'}});
    });
});
