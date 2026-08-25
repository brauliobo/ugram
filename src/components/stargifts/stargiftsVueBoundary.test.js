import {existsSync, readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';

const root = resolve('src/components/stargifts');
const read = (name) => readFileSync(resolve(root, name), 'utf8');

describe('star-gift Vapor ownership', () => {
  it('keeps every migrated production owner free of Solid and JSX ownership', () => {
    const source = [
      'profileList.js',
      'profileStore.js',
      'StarGiftBackdrop.vue',
      'StarGiftBadge.vue',
      'StarGiftsGrid.vue',
      'StarGiftTransferPreview.vue',
      'transferPreview.js'
    ].map(read).join('\n');

    expect(source).not.toMatch(/solid-js|solidJs\/|solid-js\/web|createSignal|createEffect|\.jsx|mountVue\(/);
    expect(source).toContain('<script setup vapor>');
    expect(source).toContain('<template lang="pug">');
    expect(source).toContain('src="/assets/img/anon_paid_reaction.png"');
    expect(source).not.toContain('src="assets/img/anon_paid_reaction.png"');
    expect(existsSync(resolve('public/assets/img/anon_paid_reaction.png'))).toBe(true);
  });

  it('keeps the profile compatibility boundary DOM-based and delegates gift links to the model', () => {
    const source = read('profileList.js');
    const grid = read('StarGiftsGrid.vue');

    expect(source).toContain("mode: VueRegionMode.PURE_VAPOR");
    expect(source).toContain('controller: model');
    expect(grid).toContain('giftActions?.sendGiftLink');
    expect(grid).not.toContain('appMessagesManager.sendText');
  });

  it('retains the native compatibility callers for profile, transfer, and tooltip surfaces', () => {
    const profile = read('profileList.js');
    const transfer = read('transferPreview.js');
    const tooltip = readFileSync(resolve('src/components/chat/priceChangedInterceptor/priceChangedTooltip.js'), 'utf8');

    expect(profile).toContain("import StarGiftsProfileTabSurface from '@components/stargifts/StarGiftsProfileTab.vue';");
    expect(transfer).toContain("mode: VueRegionMode.PURE_VAPOR");
    expect(tooltip).toContain("import showTooltip from '@components/tooltip';");
    expect(tooltip).not.toContain('solid-js');
  });
});
