import {readFileSync} from 'node:fs';
import {compileTemplate, parse} from '@vue/compiler-sfc';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('suggest-post Vue boundary', () => {
  it('compiles the native Pug body', () => {
    const path = './SuggestPostPopupContent.vue';
    const parsed = parse(read(path), {filename: path});
    expect(parsed.errors).toEqual([]);
    const template = parsed.descriptor.template;
    const compiled = compileTemplate({
      filename: path,
      id: path,
      preprocessLang: template.lang,
      source: template.content
    });
    expect(compiled.errors).toEqual([]);
  });

  it('keeps the public bridge and paywall while removing composer-path Solid ownership', () => {
    const owner = read('./index.js');
    const component = read('./SuggestPostPopupContent.vue');
    expect(owner).toContain('export function showSuggestPostPopup');
    expect(owner).toContain("component: SuggestPostPopupContent");
    expect(owner).toContain('PopupElement.createPopup(PopupStars, {spendPurposePeerId})');
    expect(owner).toContain('this.mountHandle.unmount()');
    expect(component).toContain('<template lang="pug">');
    expect(component).toContain('focusFrame = requestAnimationFrame(() => starsInput.value?.focus())');
    expect(component).not.toMatch(/solid-js|defineSolidElement|HotReloadGuard|SimpleFormField|I18nTsx/);
    expect(owner).not.toMatch(/solid-js|defineSolidElement|HotReloadGuard|appendSolid/);
  });
});
