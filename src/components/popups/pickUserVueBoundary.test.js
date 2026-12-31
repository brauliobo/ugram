import {existsSync, readFileSync} from 'node:fs';
import {compileTemplate, parse} from '@vue/compiler-sfc';
import {readFileOrBundle} from '@/tests/helpers/readSourceBundle';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('pick user Vue boundary', () => {
  it('compiles every native Pug owner in the production boundary', () => {
    for(const path of [
      './PickUserPopup.vue',
      './PickUserForwardFooter.vue',
      './PickUserFolderTabs.vue'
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

  it('keeps the public owner on the Vue lifecycle and removes the Solid popup owner', () => {
    const owner = read('./pickUser.js');
    expect(owner).toContain("from '@components/popups/vuePopupLifecycle'");
    expect(owner).toContain("from '@components/popups/PickUserPopup.vue'");
    expect(owner).not.toMatch(/PopupElement|PopupContext|createPopup|solid-js|\brender\(|__awaiter/);
    expect(existsSync(new URL('./pickUser.jsx', import.meta.url))).toBe(false);
    expect(existsSync(new URL('./pickUserSolidFooter.jsx', import.meta.url))).toBe(false);
  });

  it('keeps the transitive picker-owned popup, footer, and folder boundary Vue-native', () => {
    const sources = [
      './pickUser.js',
      './PickUserPopup.vue',
      './PickUserForwardFooter.vue',
      './PickUserFolderTabs.vue',
      './pickUserModel.js',
      './forwardShareSelection.js'
    ].map(read).join('\n');
    expect(sources).not.toMatch(/apiManager\.invokeApi|navigator\.mediaDevices\.getUserMedia/);
    expect(sources).not.toMatch(/solid-js|solid-js\/web|\brender\(|createSignal|createRoot/);
    expect(read('./pickUser.js')).not.toMatch(/\.jsx['"]|FoldersTabs|customFooter/);
    expect(read('./PickUserPopup.vue')).toContain('PickUserForwardFooter');
    expect(read('./PickUserPopup.vue')).toContain('PickUserFolderTabs');
    expect(read('./PickUserForwardFooter.vue')).toContain('InputFieldAnimated');
    expect(read('./PickUserFolderTabs.vue')).toContain("from '@/vue/composables/useFolders'");
  });

  it('uses a framework-neutral footer data and action contract at the only first-party caller', () => {
    const caller = read('./forward.js');
    expect(caller).toContain('createForwardFooterController');
    expect(caller).toContain("type: 'forward-message'");
    expect(caller).not.toMatch(/footer:\s*\(\)|InputFieldMessage|PopupElement\.FooterButton/);
  });

  it('retains search, pagination, stale suppression, avatars, and topic selection through existing owners', () => {
    const owner = read('./pickUser.js');
    const selector = readFileOrBundle('src/components/appSelectPeers.js');
    const selectorSearch = read('../selectorSearch.js');
    expect(owner).toContain('new AppSelectPeers');
    expect(owner).toContain('backend.model.dialog.getIndex');
    expect(owner).toContain('shouldOpenForumTopicSelector');
    expect(selectorSearch).toContain('debounceTime: 200');
    expect(selector).toContain('getTempId');
    expect(selector).toContain('this.scrollable.onScrolledBottom');
    expect(selector).toContain('avatarNew');
  });
});
