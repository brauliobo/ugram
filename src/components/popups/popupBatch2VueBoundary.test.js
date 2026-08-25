import {readFileSync} from 'node:fs';
import {compileTemplate, parse} from '@vue/compiler-sfc';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('popup batch 2 Vue boundary', () => {
  it('compiles every Pug popup template', () => {
    for(const path of [
      './DatePickerPopup.vue',
      './DatePickerMediaThumb.vue',
      './PasswordPopup.vue',
      './PickCountryPopup.vue',
      './CreateContactPopup.vue'
    ]) {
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
    }
  });

  it('keeps all four public owners on the Vue lifecycle without procedural or Solid popup rendering', () => {
    const owners = [
      './datePicker.js',
      './password.js',
      './pickCountry.js',
      './createContact.js'
    ].map(read).join('\n');
    expect(owners).toContain("from '@components/popups/vuePopupLifecycle'");
    expect(owners).not.toMatch(/solid-js|PopupElement|PopupPeer|showPickUserPopup|createPopup|__awaiter/);
  });

  it('keeps raw MTProto invocation out of migrated popup UI', () => {
    const sources = [
      './datePicker.js',
      './password.js',
      './pickCountry.js',
      './createContact.js',
      './DatePickerPopup.vue',
      './PasswordPopup.vue',
      './PickCountryPopup.vue',
      './CreateContactPopup.vue',
      './transferStarGift.jsx'
    ].map(read).join('\n');
    expect(sources).not.toMatch(/apiManager\.invokeApi/);
  });
});
