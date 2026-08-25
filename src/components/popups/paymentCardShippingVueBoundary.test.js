import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';

const files = [
  'src/components/popups/paymentCard.js',
  'src/components/popups/PaymentCardPopup.vue',
  'src/components/popups/paymentShipping.js',
  'src/components/popups/PaymentShippingPopup.vue',
  'src/components/popups/giftPremium.js',
  'src/components/popups/GiftPremiumPopup.vue'
].map((file) => resolve(process.cwd(), file));

describe('payment card and shipping popup native boundary', () => {
  it('uses pure Vapor/Pug controllers and keeps legacy VDOM out of the graph', () => {
    for(const file of files) {
      const source = readFileSync(file, 'utf8');
      expect(source).not.toMatch(/solid-js|solid-js\/web|PopupElement|createPopup\(/);
    }
    expect(readFileSync(files[1], 'utf8')).toContain('<script setup vapor>');
    expect(readFileSync(files[1], 'utf8')).toContain('<template lang="pug">');
    expect(readFileSync(files[3], 'utf8')).toContain('<script setup vapor>');
    expect(readFileSync(files[3], 'utf8')).toContain('<template lang="pug">');
    expect(readFileSync(files[5], 'utf8')).toContain('<script setup vapor>');
    expect(readFileSync(files[5], 'utf8')).toContain('<template lang="pug">');
  });

  it('keeps native and iframe provider contracts on the controller boundary', () => {
    const card = readFileSync(files[0], 'utf8');
    const shipping = readFileSync(files[2], 'utf8');
    expect(card).toContain("'stripe'");
    expect(card).toContain("'smartglocal'");
    expect(card).toContain('onIframeSubmit');
    expect(card).toContain("dispatchEvent('finish'");
    expect(shipping).toContain('validateRequestedInfo');
    expect(shipping).toContain("dispatchEvent('finish'");
    expect(readFileSync(files[4], 'utf8')).toContain("inputInvoicePremiumGiftCode");
  });
});
