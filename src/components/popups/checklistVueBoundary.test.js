import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';

const root = resolve('src/components/popups');
const read = (name) => readFileSync(resolve(root, name), 'utf8');

describe('native checklist popup boundary', () => {
  it('keeps create, edit, append, and payment handoff in pure Vapor/Pug', () => {
    const controller = read('checklist.js');
    const component = read('ChecklistPopup.vue');
    expect(controller).toContain('appendTodo');
    expect(controller).toContain('inputMediaTodo');
    expect(controller).toContain('prepareStarsForPayment');
    expect(controller).toContain('VueRegionMode.PURE_VAPOR');
    expect(component).toContain('<script setup vapor>');
    expect(component).toContain('<template lang="pug">');
    expect(component).not.toMatch(/solid-js|PopupElement|createPopup|\.jsx/);
  });
});
