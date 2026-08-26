import {describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';
import AppPaymentsManager from '@appManagers/appPaymentsManager';

function makeManager() {
    const calls = [];
    const invokeApiSingleProcess = vi.fn(({method, params, processResult}) => {
        calls.push({method, params});
        const result = method.includes('Url') ? {url: 'https://t.me/revenue'} : {_: 'payments.result', users: [], chats: []};
        return Promise.resolve(processResult ? processResult(result) : result);
    });
    const getInputPeerById = vi.fn((peerId) => ({_: 'inputPeer', peerId}));
    const getUserInput = vi.fn((userId) => ({_: 'inputUser', user_id: userId}));
    const manager = new AppPaymentsManager();
    Object.assign(manager, {
        apiManager: {invokeApiSingleProcess},
        appPeersManager: {getInputPeerById, saveApiPeers: vi.fn()},
        appUsersManager: {getUserInput},
        rootScope: {myId: (10).toPeerId(false), dispatchEvent: vi.fn()}
    });
    return {manager, calls, getInputPeerById, getUserInput, invokeApiSingleProcess};
}

describe('AppPaymentsManager revenue and affiliate APIs', () => {
    it('caches revenue stats and exposes ad-account and withdrawal URLs', async() => {
        const {manager, calls, invokeApiSingleProcess} = makeManager();
        const first = await manager.getStarsRevenueStats({peerId: (10).toPeerId(false), dark: true});
        const second = await manager.getStarsRevenueStats({peerId: (10).toPeerId(false), dark: true});

        expect(first).toMatchObject({_: 'payments.result'});
        expect(second).toBe(first);
        expect(invokeApiSingleProcess).toHaveBeenCalledTimes(1);

        await manager.getStarsRevenueAdsAccountUrl((10).toPeerId(false));
        await manager.getStarsRevenueWithdrawalUrl({
            peerId: (10).toPeerId(false),
            amount: '100',
            password: {_: 'inputCheckPasswordSRP'}
        });
        expect(calls[1]).toMatchObject({method: 'payments.getStarsRevenueAdsAccountUrl'});
        expect(calls[2]).toMatchObject({
            method: 'payments.getStarsRevenueWithdrawalUrl',
            params: {
                amount: '100',
                password: {_: 'inputCheckPasswordSRP'}
            }
        });
    });

    it('owns affiliate setup, listing, sorting, and revocation calls', async() => {
        const {manager, calls, getUserInput} = makeManager();
        const peerId = (10).toPeerId(false);
        const botId = (20).toUserId();

        await manager.getConnectedStarRefBots({peerId, offsetDate: 100, offsetLink: 'old', limit: 20});
        await manager.getConnectedStarRefBot({peerId, bot: botId});
        await manager.getSuggestedStarRefBots({peerId, sort: 'date', offset: 'next', limit: 10});
        await manager.connectStarRefBot({peerId, bot: botId});
        await manager.editConnectedStarRefBot({peerId, link: 'ref-link', revoked: true});

        expect(getUserInput).toHaveBeenCalledWith(20);
        expect(calls.map(({method}) => method)).toEqual([
            'payments.getConnectedStarRefBots',
            'payments.getConnectedStarRefBot',
            'payments.getSuggestedStarRefBots',
            'payments.connectStarRefBot',
            'payments.editConnectedStarRefBot'
        ]);
        expect(calls[2].params).toMatchObject({order_by_date: true, offset: 'next', limit: 10});
        expect(calls[4].params).toMatchObject({revoked: true, link: 'ref-link'});
    });
});
