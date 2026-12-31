import {describe, expect, it, vi} from 'vitest';
import {getCardDetailsInfo, getPaymentBrandIconPath} from './paymentCheckoutModel';
import {PaymentCheckoutController} from './paymentCheckoutController';
import {mockBackend} from '@/tests/helpers/mockBackend';

vi.mock('@lib/langPack', () => ({
  default: {
    format: (key) => key
  }
}));

vi.mock('@components/popups/vuePopupLifecycle', () => ({
  createVuePopup: () => ({
    addEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
    show: vi.fn(),
    hide: vi.fn(),
    forceHide: vi.fn()
  })
}));

describe('payment checkout controller contracts', () => {
  it('normalizes saved and newly entered card details for the checkout row', () => {
    expect(getCardDetailsInfo({title: 'Visa •••• 4242', icon: 'visa'})).toEqual({brand: 'Visa', title: 'Visa •••• 4242', icon: 'visa'});
    expect(getCardDetailsInfo({cardNumber: '4242 4242 4242 4242'})).toMatchObject({brand: 'visa', title: 'visa *4242'});
  });

  it('only exposes known provider icon assets', () => {
    expect(getPaymentBrandIconPath('visa')).toBe('assets/img/visa.svg');
    expect(getPaymentBrandIconPath('unknown-provider')).toBeUndefined();
  });

  it('treats an invoice whose extended_media is already unlocked (messageExtendedMedia) as a receipt in load()', async() => {
    mockBackend({});
    const paymentForm = {
      _: 'payments.paymentForm',
      form_id: '1',
      title: 'Paid Photo',
      description: 'Unlocked',
      invoice: {
        _: 'invoice',
        currency: 'USD',
        prices: [{label: 'Item', amount: 100}],
        pFlags: {}
      }
    };

    const unlocked = new PaymentCheckoutController({
      message: {
        media: {
          _: 'messageMediaInvoice',
          title: 'Paid Photo',
          extended_media: {_: 'messageExtendedMedia', media: {_: 'messageMediaPhoto'}}
        }
      }
    });
    unlocked.paymentForm = paymentForm;
    await unlocked.load();
    expect(unlocked.isReceipt).toBe(true);
    expect(unlocked.getSnapshot().receipt).toBe(true);
    expect(unlocked.getSnapshot().payLabel).toBe('Done');

    const locked = new PaymentCheckoutController({
      message: {
        media: {
          _: 'messageMediaInvoice',
          title: 'Paid Photo',
          extended_media: {_: 'messageExtendedMediaPreview'}
        }
      }
    });
    locked.paymentForm = paymentForm;
    await locked.load();
    expect(locked.isReceipt).toBe(false);
    expect(locked.getSnapshot().receipt).toBe(false);
    expect(locked.getSnapshot().payLabel).toBe('PaymentCheckoutPay');
  });
});
