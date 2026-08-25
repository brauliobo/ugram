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

describe('Edit Contact Vue ownership boundary', () => {
  it('keeps the rendered surface native to Vue and Pug', () => {
    expectPugCompiles('./EditContactTab.vue');
    const source = read('./EditContactTab.vue');
    expect(source).not.toMatch(/solid-js|__awaiter|InputFieldEmoji|avatarNew|avatarEdit|\brender\s*\(/);
    expect(source).not.toMatch(/replaceWith|replaceChildren\([^d]|\.append\s*\(/);
    expect(source).toContain('SessionAvatar');
  });

  it('keeps contact state and mutations framework-neutral', () => {
    const sources = [read('./editContactModel.js'), read('./editContactActions.js')].join('\n');
    expect(sources).not.toMatch(/from ['"]vue['"]|solid-js|invokeApi|PopupElement|__awaiter/);
    expect(sources).toContain('createEditContactController');
  });

  it('has no remaining Solid owner for the tab', () => {
    const registry = read('../solidJsTabs/tabs.js');
    const registration = read('./chatTopbarNavigation.js');
    expect(registry).toContain('export {AppAdminRecentActionsTab, AppEditContactTab} from \'@components/vueTabs/chatTopbarNavigation\'');
    expect(registration).toContain('import(\'../vueTabs/EditContactTab.vue\')');
    expect(registry).not.toMatch(/sidebarRight\/tabs\/editContact\.(jsx|tsx)/);
    expect(existsSync(new URL('../sidebarRight/tabs/editContact.jsx', import.meta.url))).toBe(false);
  });
});
