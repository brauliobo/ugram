import {describe, expect, it, vi} from 'vitest';
import AppUsernamesManager from '@appManagers/appUsernamesManager';

describe('AppUsernamesManager Fragment boundary', () => {
    it('resolves collectible username information through the manager', async() => {
        const invokeApiSingle = vi.fn().mockResolvedValue({
            _: 'fragment.collectibleInfo',
            purchase_date: 100,
            currency: 'USD',
            amount: '10',
            crypto_currency: 'TON',
            crypto_amount: '5',
            url: 'https://fragment.example/alice'
        });
        const manager = new AppUsernamesManager();
        manager.apiManager = {invokeApiSingle};
        const collectible = {_: 'inputCollectibleUsername', username: 'alice'};

        await manager.getCollectibleInfo(collectible);

        expect(invokeApiSingle).toHaveBeenCalledWith('fragment.getCollectibleInfo', {collectible});
    });
});
