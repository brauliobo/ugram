import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';

const root = resolve('src/components/popups');
const read = (name) => readFileSync(resolve(root, name), 'utf8');

describe('native Web App prepared-message popup boundary', () => {
  it('preserves picker filtering, inline sending, and finish states', () => {
    const controller = read('webAppPreparedMessage.js');
    const component = read('WebAppPreparedMessagePopup.vue');
    expect(controller).toContain('showPickUser2Popup');
    expect(controller).toContain('sendInlineResult');
    expect(controller).toContain('USER_DECLINED');
    expect(controller).toContain('this.popup.hide()');
    expect(controller).toContain('VueRegionMode.PURE_VAPOR');
    expect(component).toContain('<script setup vapor>');
    expect(component).toContain('<template lang="pug">');
    expect(component).not.toMatch(/solid-js|PopupElement|createPopup|\.jsx/);
  });
});
