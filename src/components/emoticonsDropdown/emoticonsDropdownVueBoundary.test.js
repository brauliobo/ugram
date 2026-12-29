import {existsSync, readFileSync, statSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {compileTemplate, parse} from '@vue/compiler-sfc';
import {readFileOrBundle} from '@/tests/helpers/readSourceBundle';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const root = resolve(dirname(new URL(import.meta.url).pathname), '../../..');
const renderedStackRoots = [
  'src/components/emoticonsDropdown/index.js',
  'src/components/emoticonsDropdown/tab.js',
  'src/components/emoticonsDropdown/tabs/emoji.js',
  'src/components/emoticonsDropdown/tabs/gifs.js',
  'src/components/emoticonsDropdown/tabs/stickers.js'
];
const renderedStackLeaves = new Set([
  '@components/gifsMasonry',
  '@components/stickerViewer',
  '@components/wrappers/sticker',
  '@lib/customEmoji/renderer'
]);
const ownedVueModules = new Set([
  'GroupStickersTab.vue',
  'StickerMedia.vue',
  'StickerSetPreview.vue',
  'groupStickersModel.js',
  'groupStickersNavigation.js',
  'stickerMediaController.js',
  'stickerSetPreviewController.js'
]);

function resolveOwnedImport(specifier, importer) {
  if(renderedStackLeaves.has(specifier)) return;
  let path;
  if(specifier.startsWith('@components/emoticonsDropdown/')) {
    path = resolve(root, 'src/components/emoticonsDropdown', specifier.slice('@components/emoticonsDropdown/'.length));
  } else if(specifier.startsWith('@components/vueTabs/')) {
    const relativePath = specifier.slice('@components/vueTabs/'.length);
    const ownedPath = [...ownedVueModules].find((candidate) =>
      relativePath === candidate || relativePath + '.js' === candidate
    );
    if(!ownedPath) return;
    path = resolve(root, 'src/components/vueTabs', ownedPath);
  } else if(specifier === '.') {
    path = resolve(dirname(importer), 'index');
  } else if(specifier.startsWith('.')) {
    path = resolve(dirname(importer), specifier);
  } else {
    return;
  }
  if(existsSync(path) && statSync(path).isFile()) return path;
  return ['.js', '.jsx', '.vue', '/index.js'].map((extension) => path + extension).find(existsSync);
}

function collectRenderedStack() {
  const pending = renderedStackRoots.map((path) => resolve(root, path));
  const visited = new Set();
  while(pending.length) {
    const path = pending.pop();
    if(visited.has(path)) continue;
    visited.add(path);
    const source = readFileSync(path, 'utf8');
    for(const match of source.matchAll(/(?:from\s+|import\()['"]([^'"]+)['"]/g)) {
      const dependency = resolveOwnedImport(match[1], path);
      if(dependency) pending.push(dependency);
    }
  }
  return visited;
}

describe('emoticons dropdown Vue boundary', () => {
  it('compiles the native Pug shell', () => {
    for(const path of ['./EmoticonsDropdown.vue', './EmoticonsSearch.vue', './EmoticonsSearchGroup.vue']) {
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

  it('keeps the public class on a pure Vapor shell without Solid or imperative markup', () => {
    const owner = read('./index.js');
    expect(owner).toContain('export class EmoticonsDropdown extends DropdownHover');
    expect(owner).toContain('const emoticonsDropdown = new EmoticonsDropdown()');
    expect(owner).toContain('mountVueRegion({');
    expect(owner).toContain('mode: VueRegionMode.PURE_VAPOR');
    expect(owner).toContain('EmoticonsDropdownController');
    expect(owner).toContain('createEmoticonsSearchNavigation');
    expect(owner).toContain('getSidebar: getAppSidebarRight');
    expect(owner).not.toContain("from '@components/sidebarRight';");
    expect(owner).not.toMatch(/solidJsTabs|AppGifsTab|AppStickersTab/);
    expect(owner).not.toMatch(/renderEmojiDropdownElement|ButtonIcon|createSignal|horizontalMenu|simulateClickEvent|innerHTML\s*=/);
  });

  it('keeps the rendered search route stack native Vue/Pug and outside solidJsTabs', () => {
    const sources = [
      './index.js',
      '../sidebarRight/tabs/emoticonsSearchRoutes.js',
      '../vueTabs/GifsTab.vue',
      '../vueTabs/StickersTab.vue',
      '../vueTabs/gifsModel.js',
      '../vueTabs/stickersController.js'
    ].map(read);

    expect(sources.join('\n')).not.toMatch(/@components\/solidJsTabs|solid-js/);
    expect(sources[1]).toContain("import('@components/vueTabs/GifsTab.vue')");
    expect(sources[1]).toContain("import('@components/vueTabs/StickersTab.vue')");
    expect(sources[2]).toContain('<template lang="pug">');
    expect(sources[3]).toContain('<template lang="pug">');
  });

  it('leaves content owners outside the Vue shell and centralizes shell state in the neutral controller', () => {
    const component = read('./EmoticonsDropdown.vue');
    const controller = read('./emoticonsDropdownController.js');
    expect(component).not.toMatch(/from ['"].*tabs\/(?:emoji|stickers|gifs)|SuperStickerRenderer|emojiTonePicker|solid-js/);
    expect(controller).not.toMatch(/vue|solid-js|document\.|window\.|HTMLElement/);
    expect(controller).toContain("lifecycle: 'closed'");
    expect(controller).toContain('activeTabId: -1');
    expect(controller).toContain('refreshRights');
  });

  it('keeps the bounded rendered-stack ownership transitively free of Solid', () => {
    const paths = [...collectRenderedStack()];
    const sources = paths.map((path) => readFileSync(path, 'utf8')).join('\n');
    expect(paths.map((path) => path.slice(root.length + 1))).toEqual(expect.arrayContaining([
      'src/components/emoticonsDropdown/EmoticonsSearch.vue',
      'src/components/emoticonsDropdown/EmoticonsSearchGroup.vue',
      'src/components/emoticonsDropdown/category.js',
      'src/components/emoticonsDropdown/emoticonsSearchController.js',
      'src/components/emoticonsDropdown/groupSet.js',
      'src/components/emoticonsDropdown/groupSetSection.js',
      'src/components/emoticonsDropdown/emojiTonePicker.js',
      'src/components/emoticonsDropdown/tabs/SuperStickerRenderer.js',
      'src/components/vueTabs/GroupStickersTab.vue',
      'src/components/vueTabs/groupStickersModel.js',
      'src/components/vueTabs/groupStickersNavigation.js'
    ]));
    expect(sources).not.toMatch(/solidJs|solid-js|@helpers\/solid\//);
    expect(sources).not.toMatch(/\b(?:createSignal|createEffect|createMemo|createResource|createRoot|onCleanup|getOwner|runWithOwner|Portal)\b/);
    expect(sources).not.toMatch(/__awaiter|function\s*\*|\byield\b/);
    expect(read('./groupSetSection.js')).toContain("import {openGroupStickersTab} from '@components/vueTabs/groupStickersNavigation'");
    expect(read('./groupSetSection.js')).toContain('export async function openGroupSetTab');
    expect(read('./groupSetSection.js')).toContain('const appSidebarRight = await getAppSidebarRight()');
    expect(read('./groupSetSection.js')).not.toMatch(/AppGroupStickersTab|__awaiter/);
  });

  it('treats shared downstream media engines as boundary leaves', () => {
    const paths = [...collectRenderedStack()];
    expect([...renderedStackLeaves]).toEqual(expect.arrayContaining([
      '@components/gifsMasonry',
      '@components/stickerViewer',
      '@components/wrappers/sticker',
      '@lib/customEmoji/renderer'
    ]));
  });

  it('retires the Solid search owner after removing its HMR consumer', () => {
    expect(existsSync(resolve(root, 'src/components/emoticonsDropdown/search.jsx'))).toBe(false);
    expect(existsSync(resolve(root, 'src/lib/solidjs/hotReloadGuardProvider.jsx'))).toBe(false);
  });

  it('keeps the live dropdown integration free of legacy mount and Solid cleanup owners', () => {
    const mediaViewerBase = readFileOrBundle('src/components/mediaViewer/base.js');
    const sources = [
      './index.js',
      './tab.js',
      './emoticonsDropdownE2eHarness.js',
      '../emojiDropdownButton.js',
      '../wrappers/sticker.js',
      '../../lib/customEmoji/renderer.js',
      '../../lib/lottie/lottiePlayer.js',
      '../wrappers/webPageDescription.js',
      '../mediaViewer/storyboard.js'
    ].map(read);
    sources.push(mediaViewerBase);
    const joined = sources.join('\n');
    expect(joined).not.toMatch(/from ['"]solid-js(?:\/web)?['"]/);
    expect(joined).not.toMatch(/\bmountVue\s*\(/);
    expect(joined).not.toMatch(/\b(?:createRoot|createResource|createMemo|createSignal|createEffect|onCleanup|untrack)\s*\(/);
    expect(read('../emojiDropdownButton.js')).toContain('new ListenerSetter()');
    expect(read('../wrappers/webPageDescription.js')).toContain('getAppState');
    expect(mediaViewerBase).toContain('async function prepareStoryboard');
  });
});
