import {describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';
import AppGiftsManager from '@appManagers/appGiftsManager';

function createManager(response) {
    const invokeApiSingle = vi.fn().mockResolvedValue(response);
    const invokeApiSingleProcess = vi.fn(({processResult}) => Promise.resolve(processResult ? processResult(response) : response));
    const manager = new AppGiftsManager();
    const self = (42).toPeerId(false);
    Object.assign(manager, {
        apiManager: {invokeApiSingle, invokeApiSingleProcess},
        apiUpdatesManager: {processUpdateMessage: vi.fn()},
        appDocsManager: {saveDoc: vi.fn((doc) => doc)},
        appPeersManager: {
            getInputPeerById: vi.fn((id) => ({_: 'inputPeer', id})),
            saveApiPeers: vi.fn()
        },
        rootScope: {dispatchEvent: vi.fn(), myId: self}
    });
    return {manager, invokeApiSingle, invokeApiSingleProcess};
}

function savedGift(id = 7) {
    return {
        gift: {
            _: 'starGift',
            id,
            sticker: {_: 'document', id: id + 100}
        },
        msg_id: id + 10,
        pFlags: {}
    };
}

describe('AppGiftsManager current gift parity wrappers', () => {
    it('loads craft candidates and maps them to saved-gift inputs', async() => {
        const result = {_: 'payments.savedStarGifts', count: 1, gifts: [savedGift()]};
        const {manager, invokeApiSingleProcess} = createManager(result);

        const page = await manager.getCraftStarGifts({giftId: 99, offset: 'next', limit: 20});

        expect(invokeApiSingleProcess).toHaveBeenCalledWith(expect.objectContaining({
            method: 'payments.getCraftStarGifts',
            params: {gift_id: 99, offset: 'next', limit: 20}
        }));
        expect(page.gifts[0].input).toEqual({_: 'inputSavedStarGiftUser', msg_id: 17});
        expect(page.gifts[0].ownerId).toBe((42).toPeerId(false));
    });

    it('crafts selected gifts and reconciles the resulting updates', async() => {
        const updates = {_: 'updates', updates: []};
        const {manager, invokeApiSingleProcess} = createManager(updates);
        const gift = {input: {_: 'inputSavedStarGiftUser', msg_id: 1}};

        await manager.craftStarGift(gift);

        expect(invokeApiSingleProcess).toHaveBeenCalledWith(expect.objectContaining({
            method: 'payments.craftStarGift',
            params: {stargift: [gift.input]}
        }));
        expect(manager.apiUpdatesManager.processUpdateMessage).toHaveBeenCalledWith(updates);
        expect(manager.rootScope.dispatchEvent).toHaveBeenCalledWith('star_gift_list_update', {peerId: (42).toPeerId(false)});
    });

    it('loads auction state, upgrade attributes, and collection notification controls via the manager', async() => {
        const state = {
            _: 'payments.starGiftAuctionState',
            gift: {_: 'starGift', id: 4, sticker: {_: 'document', id: 5}},
            state: {_: 'starGiftAuctionState', version: 2},
            user_state: {_: 'starGiftAuctionUserState'}
        };
        const {manager, invokeApiSingleProcess} = createManager(state);
        await manager.getStarGiftAuctionState('auction-slug', 2);
        expect(invokeApiSingleProcess).toHaveBeenCalledWith(expect.objectContaining({
            method: 'payments.getStarGiftAuctionState',
            params: {
                auction: {_: 'inputStarGiftAuctionSlug', slug: 'auction-slug'},
                version: 2
            }
        }));

        const attributesResult = {attributes: []};
        invokeApiSingleProcess.mockImplementationOnce(({processResult}) => Promise.resolve(processResult(attributesResult)));
        await expect(manager.getGiftUpgradeAttributes(4)).resolves.toEqual({models: [], backdrops: [], patterns: []});

        await manager.reorderStarGiftCollections((42).toPeerId(false), [3, 1]);
        await manager.toggleChatStarGiftNotifications((42).toPeerId(false), true);
        expect(manager.rootScope.dispatchEvent).toHaveBeenCalledWith('star_gift_collections_update', {peerId: (42).toPeerId(false), order: [3, 1]});
        expect(manager.rootScope.dispatchEvent).toHaveBeenCalledWith('star_gift_notifications_update', {peerId: (42).toPeerId(false), enabled: true});
    });
});
