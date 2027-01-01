import {describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';
import AppAccountManager from '@appManagers/appAccountManager';
import AppBoostsManager from '@appManagers/appBoostsManager';
import AppBusinessManager from '@appManagers/appBusinessManager';
import ApiManagerMethods from '@appManagers/apiManagerMethods';
import AppPaymentsManager from '@appManagers/appPaymentsManager';

describe('residual API manager boundaries', () => {
    it('keeps paid-auth login challenges on the account manager', async() => {
        const invokeApi = vi.fn().mockResolvedValue({_: 'auth.sentCode'});
        const manager = new AppAccountManager();
        Object.assign(manager, {apiManager: {invokeApi}});

        await manager.checkPaidAuth('+15551234567', 'code-hash', 'payment-form');

        expect(invokeApi).toHaveBeenCalledWith('auth.checkPaidAuth', {
            phone_number: '+15551234567',
            phone_code_hash: 'code-hash',
            form_id: 'payment-form'
        });
    });

    it('processes bot business-connection updates through the business manager', async() => {
        const updates = {_: 'updates', updates: []};
        const processUpdateMessage = vi.fn();
        const invokeApiSingleProcess = vi.fn(({processResult}) => Promise.resolve(processResult(updates)));
        const manager = new AppBusinessManager();
        Object.assign(manager, {
            apiManager: {invokeApiSingleProcess},
            apiUpdatesManager: {processUpdateMessage}
        });

        await expect(manager.getBotBusinessConnection('connection-id')).resolves.toBe(updates);
        expect(invokeApiSingleProcess).toHaveBeenCalledWith(expect.objectContaining({
            method: 'account.getBotBusinessConnection',
            params: {connection_id: 'connection-id'}
        }));
        expect(processUpdateMessage).toHaveBeenCalledWith(updates);
    });

    it('serializes bot Stars subscription cancellation flags exactly', async() => {
        const invokeApiSingle = vi.fn().mockResolvedValue({_: 'boolTrue'});
        const getUserInput = vi.fn((userId) => ({_: 'inputUser', user_id: userId}));
        const manager = new AppPaymentsManager();
        Object.assign(manager, {
            apiManager: {invokeApiSingle},
            appUsersManager: {getUserInput}
        });

        await manager.botCancelStarsSubscription(17, 'charge-id');
        await manager.botCancelStarsSubscription(17, 'charge-id', true);

        expect(invokeApiSingle).toHaveBeenNthCalledWith(1, 'payments.botCancelStarsSubscription', {
            flags: 0,
            restore: undefined,
            user_id: {_: 'inputUser', user_id: 17},
            charge_id: 'charge-id'
        });
        expect(invokeApiSingle).toHaveBeenNthCalledWith(2, 'payments.botCancelStarsSubscription', {
            flags: 1,
            restore: true,
            user_id: {_: 'inputUser', user_id: 17},
            charge_id: 'charge-id'
        });
    });

    it('normalizes a user boost list with the same peer cache as channel boosts', async() => {
        const peer = {_: 'inputPeerChannel', channel_id: 10, access_hash: 'hash'};
        const result = {
            _: 'premium.boostsList',
            flags: 0,
            count: 1,
            boosts: [{user_id: 17, expires: 123}],
            users: []
        };
        const invokeApiSingleProcess = vi.fn(({processResult}) => Promise.resolve(processResult(result)));
        const saveApiPeers = vi.fn();
        const manager = new AppBoostsManager();
        Object.assign(manager, {
            apiManager: {invokeApiSingleProcess},
            appPeersManager: {
                getInputPeerById: vi.fn(() => peer),
                saveApiPeers
            },
            appUsersManager: {
                getUserInput: vi.fn((userId) => ({_: 'inputUser', user_id: userId}))
            }
        });

        await expect(manager.getUserBoosts(10, 17)).resolves.toBe(result);
        expect(invokeApiSingleProcess).toHaveBeenCalledWith(expect.objectContaining({
            method: 'premium.getUserBoosts',
            params: {
                peer,
                user_id: {_: 'inputUser', user_id: 17}
            }
        }));
        expect(saveApiPeers).toHaveBeenCalledWith(result);
        expect(result.boosts.saved).toBe(true);
    });

    it('keeps help metadata and bot status calls in the API context', async() => {
        const inviteText = {_: 'help.inviteText', message: 'Invite'};
        const recentUrls = {_: 'help.recentMeUrls', urls: [], chats: [], users: []};
        const invokeApiSingle = vi.fn()
            .mockResolvedValueOnce(inviteText)
            .mockResolvedValueOnce({_: 'boolTrue'});
        const invokeApiSingleProcess = vi.fn(({processResult}) => Promise.resolve(processResult(recentUrls)));
        const saveApiPeers = vi.fn();
        const manager = new ApiManagerMethods();
        Object.assign(manager, {
            invokeApiSingle,
            invokeApiSingleProcess,
            appPeersManager: {saveApiPeers}
        });

        await expect(manager.getInviteText()).resolves.toBe(inviteText);
        await expect(manager.getRecentMeUrls('https://t.me/share')).resolves.toBe(recentUrls);
        await manager.setBotUpdatesStatus(4, 'pending');

        expect(invokeApiSingle).toHaveBeenNthCalledWith(1, 'help.getInviteText');
        expect(invokeApiSingleProcess).toHaveBeenCalledWith(expect.objectContaining({
            method: 'help.getRecentMeUrls',
            params: {referer: 'https://t.me/share'}
        }));
        expect(saveApiPeers).toHaveBeenCalledWith(recentUrls);
        expect(invokeApiSingle).toHaveBeenNthCalledWith(2, 'help.setBotUpdatesStatus', {
            pending_updates_count: 4,
            message: 'pending'
        });
    });
});
