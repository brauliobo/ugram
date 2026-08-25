import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';

const root = resolve('src/components/popups');
const read = (name) => readFileSync(resolve(root, name), 'utf8');

describe('boost giveaway popup compatibility boundary', () => {
  it('keeps the public lifecycle neutral while preserving the existing giveaway backend', () => {
    const controller = read('boostsViaGifts.js');
    expect(controller).toContain('BoostsViaGiftsController');
    expect(controller).toContain('addEventListener');
    expect(controller).not.toContain('PopupElement');
    expect(controller).not.toContain('createPopup');
    expect(controller).not.toContain('solid-js');
  });

  it('keeps the compatibility wrapper and giveaway surface provider-neutral', () => {
    const wrapper = read('boostsViaGifts.js');
    const controller = read('boostsViaGiftsController.js');
    const surface = read('BoostsViaGiftsPopup.vue');
    expect(wrapper).toContain('BoostsViaGiftsController');
    expect(controller).toContain('PURE_VAPOR');
    expect(surface).toContain('<script setup vapor>');
    expect(surface).toContain('<template lang="pug">');
    for(const source of [wrapper, controller, surface]) {
      expect(source).not.toContain('PopupElement');
      expect(source).not.toContain('solid-js');
      expect(source).not.toContain('createSignal');
    }
  });
});
