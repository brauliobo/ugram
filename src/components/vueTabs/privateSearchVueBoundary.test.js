import {existsSync, readFileSync} from 'node:fs';
import {compileTemplate, parse} from '@vue/compiler-sfc';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

function expectPugCompiles(path) {
  const filename = new URL(path, import.meta.url).pathname;
  const {descriptor} = parse(read(path), {filename});
  const template = descriptor.template;
  const compiled = compileTemplate({
    filename,
    id: filename,
    preprocessLang: template.lang,
    source: template.content
  });
  expect(compiled.errors).toEqual([]);
}

describe('Private Search Vue ownership boundary', () => {
  it('keeps the rendered surface native to Vue and Pug', () => {
    expectPugCompiles('./PrivateSearchTab.vue');
    expectPugCompiles('./PrivateSearchMessageRow.vue');
    const sources = [read('./PrivateSearchTab.vue'), read('./PrivateSearchMessageRow.vue')].join('\n');
    expect(sources).not.toMatch(/solid-js|__awaiter|AppSearch|createSearchGroup|InputSearch|ButtonIcon|\brender\s*\(/);
    expect(sources).not.toMatch(/replaceWith|replaceChildren|\.append\s*\(/);
    expect(sources).toContain('SessionAvatar');
    expect(sources).toContain('role="listbox"');
  });

  it('keeps search state and navigation framework-neutral', () => {
    const sources = [read('./privateSearchModel.js'), read('./privateSearchActions.js')].join('\n');
    expect(sources).not.toMatch(/from ['"]vue['"]|solid-js|invokeApi|PopupElement|__awaiter/);
    expect(sources).toContain('createPrivateSearchController');
  });

  it('has no remaining Solid owner for the tab', () => {
    const registry = read('../solidJsTabs/tabs.js');
    expect(registry).toContain("import('../vueTabs/PrivateSearchTab.vue')");
    expect(registry).not.toMatch(/sidebarRight\/tabs\/search\.(jsx|tsx)/);
    expect(existsSync(new URL('../sidebarRight/tabs/search.jsx', import.meta.url))).toBe(false);
  });
});
