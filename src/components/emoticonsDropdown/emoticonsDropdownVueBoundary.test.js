import {readFileSync} from 'node:fs';
import {compileTemplate, parse} from '@vue/compiler-sfc';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('emoticons dropdown Vue boundary', () => {
  it('compiles the native Pug shell', () => {
    const path = './EmoticonsDropdown.vue';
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

  it('keeps the public class on mountVue without shell-specific Solid or imperative markup', () => {
    const owner = read('./index.js');
    expect(owner).toContain('export class EmoticonsDropdown extends DropdownHover');
    expect(owner).toContain('const emoticonsDropdown = new EmoticonsDropdown()');
    expect(owner).toContain('mountVue({');
    expect(owner).toContain('EmoticonsDropdownController');
    expect(owner).toContain('createEmoticonsSearchNavigation');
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
});
