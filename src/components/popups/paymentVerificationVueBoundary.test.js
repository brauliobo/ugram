import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';

const componentPath = resolve(process.cwd(), 'src/components/popups/PaymentVerificationPopup.vue');
const controllerPath = resolve(process.cwd(), 'src/components/popups/paymentVerification.js');

describe('payment verification native boundary', () => {
  it('keeps the iframe lifecycle and finish contract in the native popup graph', () => {
    const component = readFileSync(componentPath, 'utf8');
    const controller = readFileSync(controllerPath, 'utf8');
    expect(component).toContain('<script setup vapor>');
    expect(component).toContain('<template lang="pug">');
    expect(component).toContain('onBeforeUnmount');
    expect(component).not.toMatch(/solid-js|\.jsx|PopupElement|createPopup\(/);
    expect(controller).toContain('VueRegionMode.PURE_VAPOR');
    expect(controller).toContain("dispatchEvent('finish')");
  });
});

