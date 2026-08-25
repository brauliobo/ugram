import {describe, expect, it} from 'vitest';
import {getCardDetailsInfo, getPaymentBrandIconPath} from './paymentCheckoutModel';

describe('payment checkout controller contracts', () => {
  it('normalizes saved and newly entered card details for the checkout row', () => {
    expect(getCardDetailsInfo({title: 'Visa •••• 4242', icon: 'visa'})).toEqual({brand: 'Visa', title: 'Visa •••• 4242', icon: 'visa'});
    expect(getCardDetailsInfo({cardNumber: '4242 4242 4242 4242'})).toMatchObject({brand: 'visa', title: 'visa *4242'});
  });

  it('only exposes known provider icon assets', () => {
    expect(getPaymentBrandIconPath('visa')).toBe('assets/img/visa.svg');
    expect(getPaymentBrandIconPath('unknown-provider')).toBeUndefined();
  });
});
