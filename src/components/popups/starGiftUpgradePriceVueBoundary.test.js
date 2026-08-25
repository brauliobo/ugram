import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';

const componentPath = resolve(process.cwd(), 'src/components/popups/StarGiftUpgradePricePopup.vue');
const controllerPath = resolve(process.cwd(), 'src/components/popups/starGiftUpgradePrice.js');

describe('star gift upgrade price native boundary', () => {
  it('keeps the price timeline in the native Vapor/Pug popup graph', () => {
    const component = readFileSync(componentPath, 'utf8');
    const controller = readFileSync(controllerPath, 'utf8');
    expect(component).toContain('<script setup vapor>');
    expect(component).toContain('<template lang="pug">');
    expect(component).not.toMatch(/solid-js|\.jsx|PopupElement|createPopup\(/);
    expect(controller).toContain('VueRegionMode.PURE_VAPOR');
    expect(controller).toContain('popup.show()');
    expect(controller).not.toMatch(/solid-js|defineSolidElement|renderComponent/);
  });
});
