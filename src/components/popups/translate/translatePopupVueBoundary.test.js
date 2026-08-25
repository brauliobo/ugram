import {readFileSync} from 'node:fs';
import {compileTemplate, parse} from '@vue/compiler-sfc';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('translate popup Vue boundary', () => {
  it('compiles the Pug surface and keeps its production graph native', () => {
    const source = read('./TranslatePopup.vue');
    const parsed = parse(source, {filename: 'TranslatePopup.vue'});
    expect(parsed.errors).toEqual([]);
    const compiled = compileTemplate({
      filename: 'TranslatePopup.vue',
      id: 'translate-popup',
      preprocessLang: parsed.descriptor.template.lang,
      source: parsed.descriptor.template.content
    });
    expect(compiled.errors).toEqual([]);
    expect(read('./index.js')).toContain('VueRegionMode.PURE_VAPOR');
    expect(`${source}\n${read('./index.js')}\n${read('./translatePopupController.js')}`)
      .not.toMatch(/solid-js|solid-js\/web|PopupElement|createPopup|renderComponent|mountVue\(|__awaiter/);
  });
});
