import {existsSync, readFileSync} from 'node:fs';
import {compileTemplate, parse} from '@vue/compiler-sfc';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('chat preview Vue boundary', () => {
  it('compiles the native Pug popup surface', () => {
    const path = './ChatPreviewPopup.vue';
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

  it('keeps the public API on the shared Vue lifecycle and removes the Solid owner', () => {
    const owner = read('./chatPreview.js');
    expect(owner).toContain("from '@components/popups/vuePopupLifecycle'");
    expect(owner).toContain('export {chatPreviewAnchorFromDialogRow}');
    expect(owner).toContain("export const CHAT_PREVIEW_POPUP_KIND = Symbol('chat-preview-popup')");
    expect(owner).toContain('export default function showChatPreviewPopup(options)');
    expect(owner).not.toMatch(/solid-js|PopupElement|createPopup|__awaiter|document\.createElement/);
    expect(existsSync(new URL('./chatPreview.jsx', import.meta.url))).toBe(false);
  });

  it('keeps Vue responsible for lifecycle while reusing the established chat renderers once', () => {
    const component = read('./ChatPreviewPopup.vue');
    const session = read('./chatPreviewSession.js');
    const background = read('./chatPreviewBackground.js');
    expect(component).toContain('<template lang="pug">');
    expect(component).toContain('createChatPreviewSession');
    expect(component).not.toMatch(/solid-js|PopupElement|document\.createElement/);
    expect(session.match(/new Chat\(/g)).toHaveLength(1);
    expect(background).toContain("import {createChatBackground} from '@components/chat/bubbles/chatBackground'");
    expect(background).not.toMatch(/solid-js|render\(/);
  });

  it('keeps raw MTProto calls and generated output out of the transitive popup boundary', () => {
    const sources = [
      './chatPreview.js',
      './ChatPreviewPopup.vue',
      './chatPreviewModel.js',
      './chatPreviewSession.js',
      './chatPreviewBackground.js'
    ].map(read).join('\n');
    expect(sources).not.toMatch(/apiManager\.invokeApi/);
    expect(sources).not.toContain('src/scripts/out/langPack.strings');
  });
});
