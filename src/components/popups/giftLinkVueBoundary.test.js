import {readFileSync} from 'node:fs';
import {compileTemplate, parse} from '@vue/compiler-sfc';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('gift link popup Vue boundary', () => {
  it('compiles the Pug gift link surface and keeps the owner native', () => {
    const component = read('./GiftLinkPopup.vue');
    const parsed = parse(component, {filename: 'GiftLinkPopup.vue'});
    expect(parsed.errors).toEqual([]);
    const compiled = compileTemplate({
      filename: 'GiftLinkPopup.vue',
      id: 'gift-link-popup',
      preprocessLang: parsed.descriptor.template.lang,
      source: parsed.descriptor.template.content
    });
    expect(compiled.errors).toEqual([]);
    const owner = read('./giftLink.js');
    expect(owner).toContain('VueRegionMode.PURE_VAPOR');
    expect(`${owner}\n${component}`).not.toMatch(/solid-js|solid-js\/web|PopupElement|createPopup|renderComponent|mountVue\(|__awaiter/);
  });
});
