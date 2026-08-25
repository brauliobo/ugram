import {existsSync, readFileSync} from 'node:fs';
import {compileTemplate, parse} from '@vue/compiler-sfc';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('pick user Vue boundary', () => {
  it('compiles the native Pug owner', () => {
    const path = './PickUserPopup.vue';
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

  it('keeps the public owner on the Vue lifecycle and removes the Solid popup owner', () => {
    const owner = read('./pickUser.js');
    expect(owner).toContain("from '@components/popups/vuePopupLifecycle'");
    expect(owner).toContain("from '@components/popups/PickUserPopup.vue'");
    expect(owner).not.toMatch(/PopupElement|PopupContext|createPopup|solid-js|\brender\(|__awaiter/);
    expect(existsSync(new URL('./pickUser.jsx', import.meta.url))).toBe(false);
  });

  it('keeps the transitive popup boundary manager-backed with one documented footer interop edge', () => {
    const sources = [
      './pickUser.js',
      './PickUserPopup.vue',
      './pickUserModel.js',
      './pickUserSolidFooter.jsx'
    ].map(read).join('\n');
    expect(sources).not.toMatch(/apiManager\.invokeApi|navigator\.mediaDevices\.getUserMedia/);
    expect(sources.match(/from 'solid-js(?:\/web)?'/g)).toHaveLength(2);
    expect(read('./pickUserSolidFooter.jsx')).toContain('compatibility edge isolated');
  });

  it('retains search, pagination, stale suppression, avatars, and topic selection through existing owners', () => {
    const owner = read('./pickUser.js');
    const selector = read('../appSelectPeers.js');
    const selectorSearch = read('../selectorSearch.js');
    expect(owner).toContain('new AppSelectPeers');
    expect(owner).toContain('getDialogIndex');
    expect(owner).toContain('shouldOpenForumTopicSelector');
    expect(selectorSearch).toContain('debounceTime: 200');
    expect(selector).toContain('getTempId');
    expect(selector).toContain('this.scrollable.onScrolledBottom');
    expect(selector).toContain('avatarNew');
  });
});
