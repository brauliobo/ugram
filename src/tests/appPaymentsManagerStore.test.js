import {describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';
import AppPaymentsManager from '@appManagers/appPaymentsManager';

function createManager(response) {
    const invokeApi = vi.fn().mockResolvedValue(response);
    const invokeApiSingle = vi.fn().mockResolvedValue(response);
    const invokeApiSingleProcess = vi.fn(({processResult}) => Promise.resolve(processResult ? processResult(response) : response));
    const manager = new AppPaymentsManager();
    Object.assign(manager, {
        apiManager: {invokeApi, invokeApiSingle, invokeApiSingleProcess},
        appUsersManager: {getUserInput: vi.fn((id) => ({_: 'inputUser', user_id: id}))},
        apiUpdatesManager: {processUpdateMessage: vi.fn()}
    });
    manager.processPaymentResult = (result) => {
        if(result?.updates) manager.apiUpdatesManager.processUpdateMessage(result.updates);
        return result;
    };
    return {manager, invokeApi, invokeApiSingle, invokeApiSingleProcess};
}

describe('AppPaymentsManager store and billing wrappers', () => {
    it('resolves bank-card issuer metadata through the payment manager', async() => {
        const response = {_: 'payments.bankCardData', title: 'Visa', open_urls: []};
        const {manager, invokeApiSingle} = createManager(response);

        await expect(manager.getBankCardData(' 4111 1111 1111 1111 ')).resolves.toBe(response);
        expect(invokeApiSingle).toHaveBeenCalledWith('payments.getBankCardData', {
            number: '4111 1111 1111 1111'
        });
        await expect(manager.getBankCardData('   ')).rejects.toMatchObject({type: 'CARD_NUMBER_INVALID'});
    });

    it('keeps saved-info and store eligibility behind the payments manager', async() => {
        const {manager, invokeApiSingle} = createManager({_: 'payments.savedInfo'});
        const purpose = {_: 'inputStorePaymentPremiumGiftCode'};
        await manager.getSavedInfo();
        await manager.canPurchaseStore(purpose);
        expect(invokeApiSingle).toHaveBeenNthCalledWith(1, 'payments.getSavedInfo');
        expect(invokeApiSingle).toHaveBeenNthCalledWith(2, 'payments.canPurchaseStore', {purpose});
    });

    it('assigns native receipts, exports invoices, and refunds Stars charges', async() => {
        const updates = {updates: {_: 'updates', updates: []}};
        const {manager, invokeApiSingle, invokeApiSingleProcess} = createManager(updates);
        const purpose = {_: 'inputStorePaymentPremiumGiftCode'};
        await manager.assignAppStoreTransaction(new Uint8Array([1]), purpose);
        await manager.assignPlayMarketTransaction({_: 'dataJSON', data: '{}'}, purpose);
        await manager.exportInvoice({_: 'inputMediaEmpty'});
        await manager.refundStarsCharge((5).toPeerId(false), 'charge');

        expect(invokeApiSingle).toHaveBeenNthCalledWith(1, 'payments.assignAppStoreTransaction', {
            receipt: new Uint8Array([1]),
            purpose
        });
        expect(invokeApiSingle).toHaveBeenNthCalledWith(2, 'payments.assignPlayMarketTransaction', {
            receipt: {_: 'dataJSON', data: '{}'},
            purpose
        });
        expect(invokeApiSingle).toHaveBeenNthCalledWith(3, 'payments.exportInvoice', {invoice_media: {_: 'inputMediaEmpty'}});
        expect(invokeApiSingleProcess).toHaveBeenCalledWith(expect.objectContaining({
            method: 'payments.refundStarsCharge',
            params: {
                user_id: {_: 'inputUser', user_id: (5).toPeerId(false)},
                charge_id: 'charge'
            }
        }));
        expect(manager.apiUpdatesManager.processUpdateMessage).toHaveBeenCalledWith(updates.updates);
    });
});
