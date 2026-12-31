import {describe, expect, it} from 'vitest';
import model from '@/backends/telegram/model/index.js';
import {
  CurrencyAmountKind,
  InvoiceKind,
  PaymentCredentialsKind,
  StorePaymentKind
} from '@backend/model';

describe('popup payment/gift/giveaway/checklist/poll payload deep-equality', () => {
  it('builds inputPaymentCredentialsSaved deep-equal to prior inline shape', () => {
    const built = model.input.paymentCredentials({
      kind: PaymentCredentialsKind.SAVED,
      id: 'cred_1',
      tmpPassword: new Uint8Array([1, 2, 3])
    });
    expect(built).toStrictEqual({
      _: 'inputPaymentCredentialsSaved',
      id: 'cred_1',
      tmp_password: new Uint8Array([1, 2, 3])
    });
  });

  it('builds inputPaymentCredentials (new card) deep-equal with save true and save false', () => {
    const withSave = model.input.paymentCredentials({
      kind: PaymentCredentialsKind.NEW,
      data: {type: 'card', token: 'tok_123'},
      save: true
    });
    expect(withSave).toStrictEqual({
      _: 'inputPaymentCredentials',
      pFlags: {save: true},
      data: {_: 'dataJSON', data: JSON.stringify({type: 'card', token: 'tok_123'})}
    });

    const withoutSave = model.input.paymentCredentials({
      kind: PaymentCredentialsKind.NEW,
      data: {type: 'card', id: 'tok_456'},
      save: false
    });
    expect(withoutSave).toStrictEqual({
      _: 'inputPaymentCredentials',
      pFlags: {save: undefined},
      data: {_: 'dataJSON', data: JSON.stringify({type: 'card', id: 'tok_456'})}
    });
  });

  it('builds paymentRequestedInfo deep-equal with and without optional shipping address', () => {
    const full = model.input.paymentRequestedInfo({
      shippingAddress: {
        streetLine1: '1 Main',
        streetLine2: '',
        city: 'NYC',
        state: 'NY',
        countryIso2: 'US',
        postCode: '10001'
      },
      name: 'Ada',
      email: 'ada@example.com',
      phone: '+15551234567'
    });
    expect(full).toStrictEqual({
      _: 'paymentRequestedInfo',
      shipping_address: {
        _: 'postAddress',
        street_line1: '1 Main',
        street_line2: '',
        city: 'NYC',
        state: 'NY',
        country_iso2: 'US',
        post_code: '10001'
      },
      name: 'Ada',
      email: 'ada@example.com',
      phone: '+15551234567'
    });

    const minimal = model.input.paymentRequestedInfo({
      shippingAddress: undefined,
      name: undefined,
      email: 'ada@example.com',
      phone: undefined
    });
    expect(minimal).toStrictEqual({
      _: 'paymentRequestedInfo',
      shipping_address: undefined,
      name: undefined,
      email: 'ada@example.com',
      phone: undefined
    });
  });

  it('builds inputInvoiceStars with stars gift and stars topup purposes deep-equal', () => {
    const userRef = {_: 'inputUser', user_id: 42, access_hash: 'h'};
    const giftPurpose = model.input.storePayment({
      kind: StorePaymentKind.STARS_GIFT,
      amount: 199,
      currency: 'USD',
      stars: 100,
      user: userRef
    });
    expect(giftPurpose).toStrictEqual({
      _: 'inputStorePaymentStarsGift',
      user_id: userRef,
      stars: 100,
      currency: 'USD',
      amount: 199
    });
    expect(model.input.invoice({kind: InvoiceKind.STARS, purpose: giftPurpose})).toStrictEqual({
      _: 'inputInvoiceStars',
      purpose: giftPurpose
    });

    const topupPurpose = model.input.storePayment({
      kind: StorePaymentKind.STARS_TOPUP,
      amount: 499,
      currency: 'USD',
      stars: 250
    });
    expect(topupPurpose).toStrictEqual({
      _: 'inputStorePaymentStarsTopup',
      stars: 250,
      currency: 'USD',
      amount: 499
    });
    expect(model.input.invoice({kind: InvoiceKind.STARS, purpose: topupPurpose})).toStrictEqual({
      _: 'inputInvoiceStars',
      purpose: topupPurpose
    });
  });

  it('builds starsAmount and starsTonAmount deep-equal', () => {
    expect(model.input.currencyAmount({kind: CurrencyAmountKind.TON, amount: '1000000000'})).toStrictEqual({
      _: 'starsTonAmount',
      amount: '1000000000'
    });
    expect(model.input.currencyAmount({kind: CurrencyAmountKind.STARS, amount: 500, nanos: 0})).toStrictEqual({
      _: 'starsAmount',
      amount: 500,
      nanos: 0
    });
  });
});
