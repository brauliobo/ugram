import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createSettingsOverviewController} from './settingsOverviewController';
import {mockBackend} from '@/tests/helpers/mockBackend';

function deferred() {
  let resolve;
  const promise = new Promise((resolvePromise) => resolve = resolvePromise);
  return {promise, resolve};
}

function createPeerId(value) {
  return {
    toString: () => String(value),
    toUserId: () => value
  };
}

function createFixture() {
  const peerId = createPeerId(17);
  const calls = [];
  const services = {
    payments: {
      getPremiumGiftOptions: vi.fn(async() => [{
        currency: 'USD',
        months: 3,
        price: 499,
        priceStars: 100,
        raw: {id: 'premium'},
        type: 'premium'
      }]),
      getStarGiftOptions: vi.fn(async() => [{
        raw: {id: 'rose', pFlags: {}, stars: 25, title: 'Rose'},
        type: 'stargift'
      }]),
      getPaymentForm: vi.fn(async() => ({
        _: 'payments.paymentFormStars',
        form_id: 'form-1',
        invoice: {currency: 'XTR'}
      })),
      getPremiumPromo: vi.fn(async() => ({
        period_options: [{amount: 499, bot_url: 'https://t.me/premium', currency: 'USD', months: 1}]
      })),
      getStarsStatus: vi.fn(async() => ({balance: {amount: 42, nanos: 0}})),
      getStarsStatusTon: vi.fn(async() => ({balance: {amount: '2500000000'}})),
      getStarsTransactions: vi.fn(async(offset, inbound, ton) => ({
        history: [{amount: ton ? {amount: '1000000000'} : {amount: 3, nanos: 0}, date: 1, id: `${ton}-${offset || 'first'}`, peer: {_: 'starsTransactionPeerAppStore'}}],
        next_offset: offset ? '' : 'next'
      })),
      sendStarsForm: vi.fn(async(invoice, formId) => calls.push({formId, invoice}))
    },
    messages: {
      getTopMessages: vi.fn(async() => ({dialogs: []}))
    },
    peers: {
      resolvePeerRef: vi.fn(async() => ({_: 'inputPeerUser'})),
      isBroadcast: vi.fn(async() => false),
      getPeer: vi.fn(async() => ({first_name: 'Casey', last_name: 'River', username: 'casey'})),
      isRegularUser: vi.fn(async() => true)
    },
    profile: {
      getProfile: vi.fn(async() => ({disallowed_gifts: {pFlags: {}}}))
    },
    users: {
      getContactsPeerIds: vi.fn(async() => [peerId]),
      searchContacts: vi.fn(async() => ({my_results: [peerId], results: []})),
      resolveUserRef: vi.fn(async() => ({_: 'inputUser', user_id: 17}))
    }
  };
  mockBackend(services);
  return {calls, services, peerId};
}

describe('settings overview controller', () => {
  it('loads Premium plans and tracks live Premium state', async() => {
    const fixture = createFixture();
    const controller = createSettingsOverviewController({premium: false});

    await controller.openPremium();
    expect(controller.getSnapshot()).toMatchObject({
      loading: false,
      premiumActive: false,
      premiumPlans: [{amount: 499, botUrl: 'https://t.me/premium', currency: 'USD', months: 1}],
      view: 'premium'
    });
    controller.setPremium(true);
    expect(controller.getSnapshot().premiumActive).toBe(true);

    const pendingPromo = deferred();
    fixture.services.payments.getPremiumPromo.mockReturnValueOnce(pendingPromo.promise);
    const reopening = controller.openPremium();
    expect(controller.getSnapshot()).toMatchObject({loading: true, premiumPlans: []});
    pendingPromo.resolve({period_options: []});
    await reopening;
    controller.dispose();
  });

  it('loads Stars and TON balances with paginated history', async() => {
    const fixture = createFixture();
    const controller = createSettingsOverviewController();

    await controller.openWallet(false);
    expect(controller.getSnapshot()).toMatchObject({historyOffset: 'next', ton: false, view: 'wallet', walletBalance: '42'});
    await controller.loadMoreHistory();
    expect(controller.getSnapshot().history).toHaveLength(2);

    const pendingTonStatus = deferred();
    fixture.services.payments.getStarsStatusTon.mockReturnValueOnce(pendingTonStatus.promise);
    const openingTon = controller.openWallet(true);
    expect(controller.getSnapshot()).toMatchObject({loading: true, ton: true, walletBalance: ''});
    pendingTonStatus.resolve({balance: {amount: '2500000000'}});
    await openingTon;
    expect(controller.getSnapshot()).toMatchObject({ton: true, walletBalance: '2.5'});
    controller.dispose();
  });

  it('searches recipients, loads allowed gifts, and submits the selected gift through backend services', async() => {
    const fixture = createFixture();
    const controller = createSettingsOverviewController();

    await controller.openGiftRecipients();
    expect(fixture.services.users.getContactsPeerIds).toHaveBeenCalledWith('', false, 'name', 50);
    expect(fixture.services.messages.getTopMessages).toHaveBeenCalledWith({folderId: 0, limit: 50});
    expect(controller.getSnapshot().recipients[0]).toMatchObject({name: 'Casey River', username: '@casey'});
    await controller.searchRecipients('casey');
    expect(fixture.services.users.searchContacts).toHaveBeenCalledWith('casey', 50);
    await controller.selectRecipient(controller.getSnapshot().recipients[0]);
    expect(controller.getSnapshot()).toMatchObject({
      giftOptions: [{id: 'star-rose', stars: 25, title: 'Rose'}],
      premiumOptions: [{id: 'premium-3', stars: 100}],
      view: 'gift-options'
    });
    controller.selectGift(controller.getSnapshot().giftOptions[0]);
    await controller.sendGift();

    expect(fixture.services.payments.getPaymentForm).toHaveBeenCalledWith(expect.objectContaining({
      _: 'inputInvoiceStarGift',
      gift_id: 'rose'
    }));
    expect(fixture.services.payments.getPaymentForm.mock.calls[0][0]).toStrictEqual({
      _: 'inputInvoiceStarGift',
      gift_id: 'rose',
      message: undefined,
      peer: {_: 'inputPeerUser'},
      pFlags: {}
    });
    expect(fixture.calls).toEqual([{formId: 'form-1', invoice: expect.objectContaining({_: 'inputInvoiceStarGift'})}]);
    expect(controller.getSnapshot().view).toBeUndefined();

    await controller.openGiftRecipients();
    await controller.selectRecipient(controller.getSnapshot().recipients[0]);
    controller.selectGift(controller.getSnapshot().premiumOptions[0]);
    await controller.sendGift();
    expect(fixture.services.payments.getPaymentForm.mock.calls[1][0]).toStrictEqual({
      _: 'inputInvoicePremiumGiftStars',
      message: undefined,
      months: 3,
      user_id: {_: 'inputUser', user_id: 17}
    });
    controller.dispose();
  });

  it('respects disallowed_gifts settings on recipient profile when filtering gifts and premium options', async() => {
    const fixture = createFixture();
    fixture.services.profile.getProfile.mockResolvedValueOnce({
      disallowed_gifts: {
        _: 'disallowedGiftsSettings',
        pFlags: {
          disallow_premium_gifts: true,
          disallow_unlimited_stargifts: true
        }
      }
    });
    const controller = createSettingsOverviewController();
    await controller.openGiftRecipients();
    await controller.selectRecipient(controller.getSnapshot().recipients[0]);
    expect(controller.getSnapshot().premiumOptions).toEqual([]);
    expect(controller.getSnapshot().giftOptions).toEqual([]);
    controller.dispose();
  });

  it('guards busy closes, supports gift back navigation, and reports service errors', async() => {
    const fixture = createFixture();
    const pending = deferred();
    fixture.services.payments.sendStarsForm.mockImplementation(() => pending.promise);
    const controller = createSettingsOverviewController();

    await controller.openGiftRecipients();
    await controller.selectRecipient(controller.getSnapshot().recipients[0]);
    controller.selectGift(controller.getSnapshot().giftOptions[0]);
    expect(controller.back()).toBe(true);
    controller.selectGift(controller.getSnapshot().giftOptions[0]);
    const sending = controller.sendGift();
    await vi.waitFor(() => expect(controller.getSnapshot().busy).toBe(true));
    expect(controller.close()).toBe(false);
    pending.resolve();
    await sending;
    expect(controller.getSnapshot().view).toBeUndefined();

    fixture.services.payments.getPremiumPromo.mockRejectedValueOnce(new Error('Premium unavailable'));
    await controller.openPremium();
    expect(controller.getSnapshot()).toMatchObject({error: 'Premium unavailable', loading: false, view: 'premium'});
    controller.dispose();
  });

  it('suppresses stale and disposed requests and has no framework, DOM, popup, or raw API dependency', async() => {
    const fixture = createFixture();
    const first = deferred();
    fixture.services.payments.getPremiumPromo.mockReturnValueOnce(first.promise);
    const controller = createSettingsOverviewController();
    const listener = vi.fn();
    controller.subscribe(listener);
    const premium = controller.openPremium();
    await controller.openWallet(false);
    expect(controller.getSnapshot()).toMatchObject({premiumPlans: [], view: 'wallet', walletBalance: '42'});
    first.resolve({period_options: [{months: 99}]});
    await premium;
    expect(controller.getSnapshot().view).toBe('wallet');
    controller.dispose();
    listener.mockClear();
    controller.setPremium(true);
    expect(listener).not.toHaveBeenCalled();

    const source = readFileSync(resolve('src/vue/settings/settingsOverviewController.js'), 'utf8');
    expect(source).not.toMatch(/solid-js|from 'vue'|document\.|window\.|@components\/popups|Popup|invokeApi|__awaiter/);
  });
});
