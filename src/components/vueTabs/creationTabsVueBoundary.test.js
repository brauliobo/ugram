import {existsSync, readFileSync} from 'node:fs';
import {compileTemplate, parse} from '@vue/compiler-sfc';
import {readFileOrBundle} from '@/tests/helpers/readSourceBundle';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

function expectPugTemplateToCompile(path) {
  const source = read(path);
  const parsed = parse(source, {filename: path});
  expect(parsed.errors).toEqual([]);
  const template = parsed.descriptor.template;
  const compiled = compileTemplate({
    filename: path,
    id: path,
    preprocessLang: template.lang,
    source: template.content
  });
  expect(compiled.errors).toEqual([]);
  return source;
}

describe('creation tabs Vue boundary', () => {
  it('compiles all three native Vue Pug surfaces', () => {
    expectPugTemplateToCompile('./NewGroupTab.vue');
    expectPugTemplateToCompile('./NewChannelTab.vue');
    expectPugTemplateToCompile('./CreateCommunityTab.vue');
    expectPugTemplateToCompile('./CreationAvatarEditor.vue');
  });

  it('keeps rendered state and actions free of Solid and imperative button owners', () => {
    const sources = [
      read('./NewGroupTab.vue'),
      read('./NewChannelTab.vue'),
      read('./CreateCommunityTab.vue'),
      read('./CreationAvatarEditor.vue'),
      read('./newGroupModel.js'),
      read('./newChannelModel.js'),
      read('./communityCreateModel.js')
    ].join('\n');
    expect(sources).not.toMatch(/from ['"]solid-js|ButtonCorner|buttonTsx|InputFieldTsx|useSuperTab|__awaiter/);
    expect(sources).toContain('Teleport(:to="props.tab.content")');
    expect(sources).toContain('role="alert"');
  });

  it('proves the superseded Solid owners have no production files', () => {
    expect(existsSync(new URL('../sidebarLeft/tabs/newGroup.jsx', import.meta.url))).toBe(false);
    expect(existsSync(new URL('../sidebarLeft/tabs/newChannel.jsx', import.meta.url))).toBe(false);
    expect(existsSync(new URL('../communities/createCommunity.jsx', import.meta.url))).toBe(false);
    const tabs = readFileOrBundle('src/components/solidJsTabs/tabs.js');
    expect(tabs).toContain("getComponentModule: () => import('@components/vueTabs/NewGroupTab.vue')");
    expect(tabs).toContain("getComponentModule: () => import('@components/vueTabs/NewChannelTab.vue')");
    expect(tabs).toContain("getComponentModule: () => import('@components/vueTabs/CreateCommunityTab.vue')");
  });

  it('keeps shared creation behavior in one avatar host and focused neutral controllers', () => {
    const group = read('./NewGroupTab.vue');
    const channel = read('./NewChannelTab.vue');
    expect(group).toContain('CreationAvatarEditor');
    expect(channel).toContain('CreationAvatarEditor');
    expect(group).not.toContain("import('@components/avatarEdit')");
    expect(channel).not.toContain("import('@components/avatarEdit')");
    expect(read('./communityManagementModel.js')).not.toContain('createCommunityCreateController');
  });
});
