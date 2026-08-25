import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';

const componentPath = resolve(process.cwd(), 'src/components/popups/PaymentShippingMethodsPopup.vue');
const controllerPath = resolve(process.cwd(), 'src/components/popups/paymentShippingMethods.js');

describe('payment shipping methods native boundary', () => {
  it('keeps shipping selection in a pure Vapor/Pug surface', () => {
    const component = readFileSync(componentPath, 'utf8');
    const controller = readFileSync(controllerPath, 'utf8');
    expect(component).toContain('<script setup vapor>');
    expect(component).toContain('<template lang="pug">');
    expect(component).not.toMatch(/solid-js|\.jsx|PopupElement|createPopup\(/);
    expect(controller).toContain('VueRegionMode.PURE_VAPOR');
    expect(component).toContain("dispatchEvent('finish'");
  });
});
