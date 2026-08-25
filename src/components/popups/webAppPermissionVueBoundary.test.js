import {readFileSync} from 'node:fs';
import {compileTemplate, parse} from '@vue/compiler-sfc';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('web app permission popup boundary', () => {
  it('keeps location and emoji permissions on one pure Vapor/Pug surface', () => {
    const component = read('./WebAppPermissionPopup.vue');
    const parsed = parse(component, {filename: 'WebAppPermissionPopup.vue'});
    expect(parsed.errors).toEqual([]);
    const compiled = compileTemplate({
      filename: 'WebAppPermissionPopup.vue',
      id: 'web-app-permission-popup',
      preprocessLang: parsed.descriptor.template.lang,
      source: parsed.descriptor.template.content
    });
    expect(compiled.errors).toEqual([]);
    const owners = [
      './webAppPermission.js',
      './webAppEmojiStatusAccess.js',
      './webAppLocationAccess.js'
    ].map(read).join('\n');
    expect(owners).toContain('VueRegionMode.PURE_VAPOR');
    expect(`${owners}\n${component}`).not.toMatch(/solid-js|solid-js\/web|PopupElement|createPopup|appendSolid|__awaiter/);
  });
});
