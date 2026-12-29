import {existsSync, readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {compileScript, compileTemplate, parse} from '@vue/compiler-sfc';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {nextTick} from 'vue';

vi.mock('@lib/langPack', () => {
  const strings = {
    'ClientPip.PlaceholderTitle': 'Ugram is open in another window',
    'ClientPip.PlaceholderDescription': 'Return here anytime.',
    'ClientPip.ReturnToTab': 'Return to tab',
    AddToFolderSearch: 'Type to search folders',
    AddToFolderEmptySearchResult: 'No folders found',
    AddToFolderTip: 'Tip'
  };
  const i18n = (key) => {
    const span = document.createElement('span');
    span.textContent = strings[key] || key;
    return span;
  };
  const I18n = {
    format: (key) => strings[key] || key,
    getIsRTL: () => false
  };
  return {default: I18n, I18n, i18n};
});

vi.mock('@components/chat/composerSelectedEffect', () => ({
  default: vi.fn(() => vi.fn(async() => undefined))
}));

vi.mock('@lib/rootScope', () => ({
  default: {
    managers: {
      dialogsStorage: {
        getAnyDialog: vi.fn(async() => undefined)
      }
    }
  }
}));

vi.mock('@components/appNavigationController', () => ({
  default: {
    registerEscapeHandler: vi.fn(() => vi.fn())
  }
}));

vi.mock('@components/tooltip', () => ({
  default: vi.fn(() => ({close: vi.fn()}))
}));

vi.mock('@components/sidebarLeft/foldersSidebarContent/FolderAnimatedIcon.vue', async() => {
  const {defineComponent, h} = await import('vue');
  return {
    default: defineComponent({
      name: 'FolderAnimatedIconMock',
      props: ['docId', 'emoji', 'color', 'size', 'dontAnimate'],
      render() {
        return h('span', {class: 'mock-folder-animated-icon'}, this.emoji || String(this.docId || ''));
      }
    })
  };
});

vi.mock('@components/addToFolderDropdownMenu/utils', () => ({
  fetchDialogFilters: vi.fn(async() => []),
  addToFilter: vi.fn(async() => {}),
  removeFromFilter: vi.fn(async() => {}),
  wrapFolderTitleInSpan: (text) => {
    const span = document.createElement('span');
    const charSpans = String(text || '').split('').map((ch) => {
      const charSpan = document.createElement('span');
      charSpan.textContent = ch;
      span.append(charSpan);
      return charSpan;
    });
    return {span, charSpansGroups: [charSpans]};
  }
}));

const cleanupSpy = vi.fn();
vi.mock('@components/inputFieldEmoji', () => {
  class MockInputFieldEmoji {
    constructor(options) {
      this.options = options;
      this.container = document.createElement('div');
      this.container.className = 'mock-input-field-emoji';
      this.input = document.createElement('input');
      this.container.append(this.input);
      this._value = '';
    }

    get value() {
      return this.input.value;
    }

    set value(next) {
      this._value = next;
      this.input.value = typeof next === 'string' ? next : next?.textContent || '';
    }

    cleanup() {
      cleanupSpy();
    }
  }
  return {InputFieldEmoji: MockInputFieldEmoji};
});

vi.mock('@lib/richTextProcessor/wrapEmojiText', () => ({
  default: (text) => text || ''
}));

import IconLibrary from '@components/iconLibrary/iconLibrary';
import ClientPipPlaceholder from '@components/clientPipPlaceholder';
import SelectedEffect from '@components/chat/selectedEffect';
import AddToFolderDropdownMenu from '@components/addToFolderDropdownMenu';
import EditFolderInput from '@components/sidebarLeft/tabs/editFolderInput';

const rootDir = process.cwd();
const readSrc = (rel) => readFileSync(resolve(rootDir, 'src', rel), 'utf8');

const MIGRATED_VFCS = [
  'components/iconLibrary/IconLibrary.vue',
  'components/ClientPipPlaceholder.vue',
  'components/chat/SelectedEffect.vue',
  'components/addToFolderDropdownMenu/AddToFolderDropdownMenu.vue',
  'components/sidebarLeft/tabs/editFolderInput/EditFolderInput.vue'
];

const DELETED_JSX_FILES = [
  'components/iconLibrary/iconLibrary.jsx',
  'components/iconLibrary/trigger.jsx',
  'components/clientPipPlaceholder.jsx',
  'components/clientPip.jsx',
  'components/chat/bubbles/premiumGift.jsx',
  'components/chat/selectedEffect.jsx',
  'components/passkeyLoginButton.jsx',
  'components/languageChangeButton.jsx',
  'components/addToFolderDropdownMenu/index.jsx',
  'components/addToFolderDropdownMenu/hooks.jsx',
  'components/sidebarLeft/newAuthorization.jsx',
  'components/sidebarLeft/emojiStatusPicker.jsx',
  'components/sidebarLeft/tabs/editFolderInput/index.jsx'
];

describe('Wave 2B Pure Vapor + Pug migration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    document.body.replaceChildren();
  });

  it('compiles all Wave 2B SFCs in Pure Vapor + Pug mode without solid-js or app factories', () => {
    for(const relPath of MIGRATED_VFCS) {
      const fullPath = resolve(rootDir, 'src', relPath);
      const source = readFileSync(fullPath, 'utf8');
      expect(source, relPath).toContain('<script setup>');
      expect(source, relPath).toContain('<template lang="pug">');
      expect(source, relPath).not.toMatch(/from ['"]solid-js/);
      expect(source, relPath).not.toMatch(/\b(?:createApp|createVaporApp|vaporInteropPlugin)\b/);
      expect(source, relPath).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);

      const {descriptor, errors} = parse(source, {filename: fullPath});
      expect(errors, relPath).toEqual([]);
      expect(Boolean(descriptor.scriptSetup), relPath).toBe(true);
      const script = compileScript(descriptor, {id: relPath, vapor: true});
      expect(script.content, relPath).toContain('__vapor: true');
      const template = compileTemplate({
        filename: fullPath,
        id: relPath,
        preprocessLang: descriptor.template.lang,
        preprocessOptions: {doctype: 'html'},
        source: descriptor.template.content,
        vapor: true
      });
      expect(template.errors, relPath).toEqual([]);
    }
  });

  it('deletes retired Wave 2B JSX files and preserves pure-JS emojiStatusPicker', () => {
    for(const relPath of DELETED_JSX_FILES) {
      expect(existsSync(resolve(rootDir, 'src', relPath)), relPath).toBe(false);
    }
    const pickerSource = readSrc('components/sidebarLeft/emojiStatusPicker.js');
    expect(pickerSource).toContain('export function openEmojiStatusPicker');
    expect(pickerSource).not.toMatch(/from ['"]solid-js/);
    expect(existsSync(resolve(rootDir, 'src/components/vueTabs/PasscodeInlineSelect.vue'))).toBe(true);
  });

  it('mounts IconLibrary via Pure Vapor, tracks hover/copy, and disposes cleanly', async() => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {writeText}
    });

    const el = IconLibrary();
    document.body.append(el);
    await nextTick();

    const icons = el.querySelectorAll('.tgico');
    expect(icons.length).toBeGreaterThan(10);
    expect(el.textContent).toContain('none');

    icons[0].dispatchEvent(new MouseEvent('mouseenter'));
    await nextTick();
    expect(el.textContent).not.toContain('none');

    icons[0].click();
    await Promise.resolve();
    await nextTick();
    expect(writeText).toHaveBeenCalledOnce();
    expect(el.textContent).toContain('- Copied!');

    el.dispose();
    expect(el.querySelectorAll('.tgico')).toHaveLength(0);
  });

  it('mounts ClientPipPlaceholder via Pure Vapor and triggers onReturn', async() => {
    const onReturn = vi.fn();
    const el = ClientPipPlaceholder({onReturn});
    document.body.append(el);
    await nextTick();

    expect(el.textContent).toContain('Ugram is open in another window');
    const button = el.querySelector('button');
    expect(button).toBeTruthy();
    button.click();
    expect(onReturn).toHaveBeenCalledOnce();

    el.dispose();
    expect(el.querySelector('button')).toBeNull();
  });

  it('mounts SelectedEffect via Pure Vapor, handles async rendering, and cancels stale renders', async() => {
    let resolveFirst;
    const renderer = vi.fn((effectId) => new Promise((resolvePromise) => {
      const node = document.createElement('div');
      node.className = 'btn-send-effect';
      node.dataset.effect = String(effectId);
      if(effectId === 'first') {
        resolveFirst = () => resolvePromise(node);
      } else {
        resolvePromise(node);
      }
    }));

    const el = SelectedEffect({effect: 'first', renderer});
    document.body.append(el);
    await nextTick();

    el.setEffect('second');
    await nextTick();
    await Promise.resolve();
    await nextTick();

    resolveFirst?.();
    await Promise.resolve();
    await nextTick();

    const container = el.querySelector('.btn-send-effect-container');
    expect(container.classList.contains('is-visible')).toBe(true);
    expect(container.querySelector('.btn-send-effect')?.dataset.effect).toBe('second');

    el.setEffect(undefined);
    await nextTick();
    expect(container.classList.contains('is-visible')).toBe(false);
    expect(container.children).toHaveLength(0);

    el.dispose();
  });

  it('mounts AddToFolderDropdownMenu custom element via Pure Vapor with search and cleanup', async() => {
    const onCleanup = vi.fn();
    const filters = Array.from({length: 9}, (_, idx) => ({
      id: idx + 2,
      localId: idx + 2,
      title: {text: idx === 0 ? 'Work' : `Folder ${idx + 1}`, entities: []}
    }));
    const menu = new AddToFolderDropdownMenu();
    menu.feedProps({
      dialog: {peerId: 123, index_2: 1},
      filters,
      currentFilter: () => 0,
      onNewDialog: vi.fn(),
      onCleanup
    });
    document.body.append(menu);
    await nextTick();

    expect(menu.classList.contains('btn-menu')).toBe(true);
    const input = menu.querySelector('input');
    expect(input).toBeTruthy();

    input.value = 'Work';
    input.dispatchEvent(new Event('input', {bubbles: true}));
    await nextTick();

    const items = menu.querySelectorAll('.btn-menu-item');
    expect(items.length).toBe(9);
    expect(() => menu.controls.closeTooltip()).not.toThrow();

    menu.remove();
    expect(onCleanup).toHaveBeenCalledOnce();
  });

  it('mounts EditFolderInput custom element via Pure Vapor and cleans up inputField on disconnect', async() => {
    const onInput = vi.fn();
    const el = new EditFolderInput();
    el.feedProps({
      value: {text: 'News', entities: []},
      onInput
    });
    document.body.append(el);
    await nextTick();

    expect(el.controls.inputField).toBeTruthy();
    expect(el.controls.inputField.value).toBe('News');

    el.controls.inputField.input.value = 'Updates';
    el.controls.inputField.input.dispatchEvent(new Event('input', {bubbles: true}));
    expect(onInput).toHaveBeenCalledWith('Updates');

    el.feedProps({value: {text: 'Reset', entities: []}});
    expect(el.controls.inputField.value).toBe('Reset');

    el.remove();
    expect(cleanupSpy).toHaveBeenCalledOnce();
  });
});
