import {describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';
import AppGiftsManager from '@appManagers/appGiftsManager';

function makeManager(response) {
    const invokeApiSingle = vi.fn().mockResolvedValue(response);
    const getInputPeerById = vi.fn((id) => ({_: 'inputPeer', id}));
    const saveDoc = vi.fn();
    const manager = new AppGiftsManager();
    Object.assign(manager, {
        apiManager: {invokeApiSingle},
        appPeersManager: {getInputPeerById},
        appDocsManager: {saveDoc}
    });
    return {manager, invokeApiSingle, getInputPeerById, saveDoc};
}

describe('AppGiftsManager collection API wrappers', () => {
    it('creates collections through the gift manager and saves the icon document', async() => {
        const icon = {_: 'document', id: '11'};
        const collection = {collection_id: 4, icon};
        const {manager, invokeApiSingle, getInputPeerById, saveDoc} = makeManager(collection);

        await expect(manager.createCollection({peerId: 10, title: 'Saved'})).resolves.toBe(collection);
        expect(getInputPeerById).toHaveBeenCalledWith(10);
        expect(invokeApiSingle).toHaveBeenCalledWith('payments.createStarGiftCollection', {
            peer: {_: 'inputPeer', id: 10},
            title: 'Saved',
            stargift: []
        });
        expect(saveDoc).toHaveBeenCalledWith(icon);
    });

    it('deletes collections through the gift manager', async() => {
        const {manager, invokeApiSingle} = makeManager(true);

        await expect(manager.deleteCollection({peerId: 10, collectionId: 4})).resolves.toBe(true);
        expect(invokeApiSingle).toHaveBeenCalledWith('payments.deleteStarGiftCollection', {
            peer: {_: 'inputPeer', id: 10},
            collection_id: 4
        });
    });
});
