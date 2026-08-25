import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';

const root = resolve('src/components/popups');
const read = (name) => readFileSync(resolve(root, name), 'utf8');

describe('native star gift choose/wear popup boundaries', () => {
  it('keeps gift selection in a pure Vapor/Pug surface', () => {
    const controller = read('chooseGiftPopup.js');
    const component = read('ChooseGiftPopup.vue');
    expect(controller).toContain('VueRegionMode.PURE_VAPOR');
    expect(controller).toContain('getProfileGifts');
    expect(controller).toContain("dispatchEvent('finish'");
    expect(component).toContain('<script setup vapor>');
    expect(component).toContain('<template lang="pug">');
    expect(component).not.toMatch(/solid-js|PopupElement|createPopup|\.jsx/);
  });

  it('keeps collectible status updates and boost errors in the wear controller', () => {
    const controller = read('starGiftWear.js');
    const component = read('StarGiftWearPopup.vue');
    expect(controller).toContain('updateEmojiStatus');
    expect(controller).toContain('BOOSTS_REQUIRED');
    expect(controller).toContain('VueRegionMode.PURE_VAPOR');
    expect(component).toContain('<script setup vapor>');
    expect(component).toContain('<template lang="pug">');
    expect(component).not.toMatch(/solid-js|PopupElement|createPopup|\.jsx/);
  });

  it('keeps upgrade preview and payment handoff in a native controller', () => {
    const controller = read('starGiftUpgrade.js');
    const component = read('StarGiftUpgradePopup.vue');
    expect(controller).toContain('getUpgradePreview');
    expect(controller).toContain('inputInvoiceStarGiftUpgrade');
    expect(controller).toContain('inputInvoiceStarGiftPrepaidUpgrade');
    expect(controller).toContain('VueRegionMode.PURE_VAPOR');
    expect(component).toContain('<script setup vapor>');
    expect(component).toContain('<template lang="pug">');
    expect(component).not.toMatch(/solid-js|PopupElement|createPopup|\.jsx/);
  });

  it('keeps star gift information and actions in a native popup boundary', () => {
    const controller = read('starGiftInfo.js');
    const component = read('StarGiftInfoPopup.vue');
    expect(controller).toContain('getGiftValue');
    expect(controller).toContain('createStarGiftUpgradePopup');
    expect(controller).toContain('showSharingPicker2Popup');
    expect(controller).toContain('VueRegionMode.PURE_VAPOR');
    expect(component).toContain('<script setup vapor>');
    expect(component).toContain('<template lang="pug">');
    expect(component).not.toMatch(/solid-js|PopupElement|createPopup|\.jsx/);
  });
});
