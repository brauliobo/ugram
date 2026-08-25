import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';

const componentPath = resolve(process.cwd(), 'src/components/popups/StarGiftValuePopup.vue');
const controllerPath = resolve(process.cwd(), 'src/components/popups/starGiftValue.js');

describe('star gift value native boundary', () => {
  it('keeps the popup owner pure Vapor/Pug and the compatibility surface controller-only', () => {
    const component = readFileSync(componentPath, 'utf8');
    const controller = readFileSync(controllerPath, 'utf8');
    expect(component).toContain('<script setup vapor>');
    expect(component).toContain('<template lang="pug">');
    expect(component).not.toMatch(/solid-js|\.jsx|PopupElement|createPopup\(/);
    expect(controller).toContain('VueRegionMode.PURE_VAPOR');
    expect(controller).not.toMatch(/solid-js|defineSolidElement|renderComponent/);
  });
});
