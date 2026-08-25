import {readFileSync} from 'node:fs';
import {compileTemplate, parse} from '@vue/compiler-sfc';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('reacted list Vue boundary', () => {
  it('compiles the Pug popup template', () => {
    const path = './ReactedListPopup.vue';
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

  it('keeps the constructible public owner on the native Vue lifecycle', () => {
    const owner = read('./reactedList.js');
    expect(owner).toContain('class PopupReactedList extends VuePopupLifecycle');
    expect(owner).toContain("from '@components/popups/ReactedListPopup.vue'");
    expect(owner).toContain('export async function processDialogElementForReaction');
    expect(owner).not.toMatch(/PopupElement|ReactionsElement|horizontalMenu|Scrollable|appDialogsManager|__awaiter/);
  });

  it('preserves every transitive popup consumer and keeps raw MTProto out of the UI boundary', () => {
    const sources = [
      './reactedList.js',
      './ReactedListPopup.vue',
      '../chat/reactionContextMenu.js',
      '../chat/contextMenu.js',
      '../stories/viewer.jsx'
    ].map(read).join('\n');
    expect(sources).toContain("import PopupReactedList from '@components/popups/reactedList'");
    expect(sources).toContain("import {processDialogElementForReaction} from '@components/popups/reactedList'");
    expect(sources).not.toMatch(/apiManager\.invokeApi/);
  });
});
