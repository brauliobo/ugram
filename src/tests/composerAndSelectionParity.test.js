import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {nextTick} from 'vue';

const copyTextToClipboardSpy = vi.fn(async() => {});
const downloadToDiscSpy = vi.fn();
const toastNewSpy = vi.fn();
const getPeerTitleSpy = vi.fn(async({peerId}) => `Peer ${peerId}`);

vi.hoisted(() => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({
    matches: false,
    media: '',
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {}
  })));
  vi.stubGlobal('Worker', class Worker {
    addEventListener() {}
    removeEventListener() {}
    postMessage() {}
    terminate() {}
  });
  vi.stubGlobal('IntersectionObserver', class IntersectionObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  vi.stubGlobal('CSS', {supports: () => false});
});

vi.mock('@components/ripple', () => ({default: vi.fn()}));
vi.mock('@components/checkboxField', () => ({
  default: class CheckboxField {
    constructor() {
      this.input = document.createElement('input');
      this.label = document.createElement('label');
      this.label.append(this.input);
    }
  }
}));
vi.mock('@components/popups/deleteMessages', () => ({default: class PopupDeleteMessages {}}));
vi.mock('@components/popups/forward', () => ({default: vi.fn()}));
vi.mock('@components/popups/reportAd', () => ({showSelectedMessagesReport: vi.fn()}));
vi.mock('@components/popups/sendNow', () => ({default: class PopupSendNow {}}));
vi.mock('@components/singleTransition', () => ({
  default: ({element, className, forwards}) => element.classList.toggle(className, forwards)
}));
vi.mock('@components/appNavigationController', () => ({
  default: {
    pushItem: vi.fn(),
    removeByType: vi.fn()
  }
}));
vi.mock('@environment/touchSupport', () => ({default: false}));
vi.mock('@environment/standalone', () => ({default: false}));
vi.mock('@lib/langPack', () => {
  const I18n = {
    format: (key, _plain, args) => args?.length ? `${key}:${args.join(',')}` : key,
    getIsRTL: () => false,
    getSnapshot: () => ({isRTL: false}),
    subscribe: () => () => {}
  };
  const i18n = (key) => {
    const span = document.createElement('span');
    span.className = 'i18n';
    span.textContent = key;
    return span;
  };
  const _i18n = (element, key, _args, property) => {
    if(property) {
      element[property] = key;
    } else {
      element.textContent = key;
    }
    return element;
  };
  return {default: I18n, I18n, i18n, _i18n};
});
vi.mock('@helpers/clipboard', () => ({
  copyTextToClipboard: (...args) => copyTextToClipboardSpy(...args)
}));
vi.mock('@lib/appDownloadManager', () => ({
  default: {
    downloadToDisc: (...args) => downloadToDiscSpy(...args)
  }
}));
vi.mock('@components/toast', () => ({
  toastNew: (...args) => toastNewSpy(...args)
}));
vi.mock('@components/wrappers/getPeerTitle', () => ({
  default: (...args) => getPeerTitleSpy(...args)
}));
vi.mock('@helpers/prepareTextWithEntitiesForCopying', () => ({
  default: (items, meta = []) => {
    const text = items.map((item, idx) => (meta[idx] ? `${meta[idx]}\n${item.text}` : item.text)).join('\n\n');
    return {text, html: text};
  }
}));

import '@helpers/peerIdPolyfill';
import {mountVueRegion, VueRegionMode} from '@/vue';
import userPreferences from '@lib/userPreferences';
import {
  EMOTICON_REPLACEMENT_MAP,
  applyEmoticonReplacementAtCaret,
  isReplaceEmoticonsEnabled,
  replaceEmoticonBeforeCursor,
  setReplaceEmoticonsEnabled,
  subscribeReplaceEmoticons
} from '@helpers/dom/emoticonReplacer';
import StickersAndEmojiTab from '@components/vueTabs/StickersAndEmojiTab.vue';
import MarkupTooltip, {
  formatFencedCodeBlock,
  isValidCodeBlockLanguage,
  normalizeCodeBlockLanguage
} from '@components/chat/markupTooltip';
import getRichValueWithCaret from '@helpers/dom/getRichValueWithCaret';
import ChatSelectionBar from '@/vue/chat/ChatSelectionBar.vue';
import ChatSelection, {isDownloadableSelectionMessage} from '@components/chat/selection';
import ListenerSetter from '@helpers/listenerSetter';
import {mockBackend} from '@/tests/helpers/mockBackend';

describe('Wave B5: Emoticon Auto-Replace', () => {
  beforeEach(() => {
    userPreferences.clear();
  });

  afterEach(() => {
    userPreferences.clear();
    document.body.replaceChildren();
  });

  it('replaces classic tdesktop emoticons on whitespace boundary', () => {
    const cases = [
      [':) ', '😊 '],
      ['hello :-) ', 'hello 😊 '],
      ['sad :( ', 'sad 😞 '],
      ['very :-( ', 'very 😞 '],
      ['yay :D ', 'yay 😃 '],
      ['big :-D ', 'big 😃 '],
      ['wink ;) ', 'wink 😉 '],
      ['wink2 ;-) ', 'wink2 😉 '],
      ['silly :P ', 'silly 😛 '],
      ['silly2 :-P ', 'silly2 😛 '],
      ['love <3 ', 'love ❤️ '],
      ['hmm :/ ', 'hmm 😕 '],
      ['whoa :O ', 'whoa 😮 '],
      ['cool B) ', 'cool 😎 '],
      ['cry :\'( ', 'cry 😢 '],
      ['kiss :* ', 'kiss 😘 '],
      ['wat o_O ', 'wat 😳 '],
      ['line1\n:) ', 'line1\n😊 '],
      ['newline :)\n', 'newline 😊\n']
    ];

    for(const [input, expected] of cases) {
      const result = replaceEmoticonBeforeCursor(input);
      expect(result.replaced, input).toBe(true);
      expect(result.text, input).toBe(expected);
      expect(EMOTICON_REPLACEMENT_MAP[result.emoticon]).toBe(result.emoji);
    }
  });

  it('never corrupts URLs, embedded tokens, mid-typing text, or inline/fenced code', () => {
    const untouched = [
      'https:// ',
      'https://example.com ',
      'http://localhost:8080/path ',
      'https://foo.bar/a:/b ',
      'foo:) ',
      '10:30 ',
      'a:/b ',
      'hello :)',
      'hello :)  ',
      '`code :) ',
      '```js\nconst s = ":) ";\n',
      '```python\nprint(":D ")\n'
    ];

    for(const input of untouched) {
      const result = replaceEmoticonBeforeCursor(input);
      expect(result.replaced, input).toBe(false);
      expect(result.text, input).toBe(input);
    }
  });

  it('persists replaceEmoticons preference via userPreferences and respects it', () => {
    expect(isReplaceEmoticonsEnabled()).toBe(true);
    const changes = [];
    const unsubscribe = subscribeReplaceEmoticons((next) => changes.push(next));

    setReplaceEmoticonsEnabled(false);
    expect(isReplaceEmoticonsEnabled()).toBe(false);
    expect(changes).toEqual([false]);
    expect(replaceEmoticonBeforeCursor('hi :) ', {respectPreference: true}).replaced).toBe(false);

    setReplaceEmoticonsEnabled(true);
    expect(isReplaceEmoticonsEnabled()).toBe(true);
    expect(changes).toEqual([false, true]);
    expect(replaceEmoticonBeforeCursor('hi :) ', {respectPreference: true}).text).toBe('hi 😊 ');

    unsubscribe();
  });

  it('applies replacement at caret in contenteditable and skips code/pre blocks', () => {
    const editor = document.createElement('div');
    editor.contentEditable = 'true';
    const textNode = document.createTextNode('hi :) there');
    editor.append(textNode);
    document.body.append(editor);

    const range = document.createRange();
    range.setStart(textNode, 6);
    range.collapse(true);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);

    const res = applyEmoticonReplacementAtCaret(editor);
    expect(res.replaced).toBe(true);
    expect(textNode.nodeValue).toBe('hi 😊 there');

    // Inside <pre data-language="js">, emoticon must NOT be replaced
    const pre = document.createElement('pre');
    pre.dataset.language = 'js';
    const preText = document.createTextNode('const face = ":) ');
    pre.append(preText);
    editor.append(pre);

    const codeRange = document.createRange();
    codeRange.setStart(preText, preText.nodeValue.length);
    codeRange.collapse(true);
    selection.removeAllRanges();
    selection.addRange(codeRange);

    const codeRes = applyEmoticonReplacementAtCaret(editor);
    expect(codeRes.replaced).toBe(false);
    expect(preText.nodeValue).toBe('const face = ":) ');
  });

  it('exposes Replace emoticons with emoji toggle in StickersAndEmojiTab.vue (Pure Vapor)', async() => {
    const host = document.createElement('div');
    document.body.append(host);

    const settingsAdapter = {
      getSnapshot: () => ({
        stickers: {suggest: 'all', loop: true, dynamicPackOrder: true},
        emoji: {suggest: true, big: true}
      }),
      subscribe: () => () => {},
      setPath: vi.fn(async() => {})
    };

    const controller = {
      getSnapshot: () => ({
        status: 'empty',
        stickerSets: [],
        myStickerSets: [],
        quickReactionDocument: null,
        stickersError: null,
        quickReactionError: null,
        myStickersError: null
      }),
      subscribe: () => () => {},
      load: vi.fn(async() => {}),
      reorder: vi.fn(async() => {}),
      dispose: vi.fn()
    };

    const handle = mountVueRegion({
      component: StickersAndEmojiTab,
      target: host,
      mode: VueRegionMode.PURE_VAPOR,
      props: {
        tab: {openQuickReaction: vi.fn()},
        settingsAdapter,
        controllerFactory: () => controller,
        managers: {
          stickersManager: {},
          reactionsManager: {},
          emojiManager: {}
        }
      }
    });

    await nextTick();
    const toggle = host.querySelector('[data-testid="stickers-replace-emoticons"]');
    expect(toggle).not.toBeNull();
    expect(toggle.checked).toBe(true);
    expect(host.textContent).toContain('Replace emoticons with emoji');

    toggle.checked = false;
    toggle.dispatchEvent(new Event('change', {bubbles: true}));
    await nextTick();
    expect(isReplaceEmoticonsEnabled()).toBe(false);

    toggle.checked = true;
    toggle.dispatchEvent(new Event('change', {bubbles: true}));
    await nextTick();
    expect(isReplaceEmoticonsEnabled()).toBe(true);

    handle.unmount();
  });
});

describe('Wave B5: Code-Block (pre) + Language Tool in MarkupTooltip', () => {
  afterEach(() => {
    window.getSelection()?.removeAllRanges();
    document.body.replaceChildren();
    MarkupTooltip.INSTANCE = undefined;
  });

  it('validates and normalizes code-block languages and formats fenced code blocks', () => {
    for(const lang of ['', 'js', 'ts', 'python', 'bash', 'sql', 'rust', 'c++', 'c#', 'node.js']) {
      expect(isValidCodeBlockLanguage(lang), lang).toBe(true);
    }
    expect(normalizeCodeBlockLanguage('  python  ')).toBe('python');
    expect(isValidCodeBlockLanguage('bad lang')).toBe(false);
    expect(isValidCodeBlockLanguage('a'.repeat(33))).toBe(false);
    expect(formatFencedCodeBlock('const x = 1;', 'ts')).toBe('```ts\nconst x = 1;\n```');
    expect(formatFencedCodeBlock('echo hi', '')).toBe('```\necho hi\n```');
  });

  it('wraps selected composer text in a <pre data-language> code block and edits its language', () => {
    const wrapper = document.createElement('div');
    wrapper.className = 'input-message-container';
    const input = document.createElement('div');
    input.className = 'input-message-input';
    input.contentEditable = 'true';
    const textNode = document.createTextNode('const x = 42;');
    input.append(textNode);
    wrapper.append(input);
    document.body.append(wrapper);

    const selectRange = (node, start, end) => {
      const range = document.createRange();
      range.setStart(node, start);
      range.setEnd(node, end);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    };

    const tooltip = new MarkupTooltip();
    tooltip.input = input;
    tooltip.init();
    tooltip.init = null;

    expect(tooltip.buttons.pre).toBeDefined();
    expect(tooltip.buttons.monospace).toBeDefined();
    expect(tooltip.buttons.pre.dataset.markupType).toBe('pre');

    // Select text and wrap with language 'ts'
    selectRange(textNode, 0, textNode.nodeValue.length);
    tooltip.showPreEditor();
    expect(tooltip.editorMode).toBe('pre');
    expect(tooltip.container.classList.contains('is-pre')).toBe(true);
    expect(tooltip.container.classList.contains('is-link')).toBe(true);

    tooltip.linkInput.value = 'ts';
    tooltip.linkInput.dispatchEvent(new Event('input', {bubbles: true}));
    expect(tooltip.linkInput.classList.contains('is-valid')).toBe(true);

    const applied = tooltip.applyCodeBlock();
    expect(applied).toBe(true);

    const preEl = input.querySelector('pre[data-language="ts"]');
    expect(preEl).not.toBeNull();
    expect(preEl.textContent).toBe('const x = 42;');

    const extracted = getRichValueWithCaret(input, true, false);
    expect(extracted.value).toBe('const x = 42;');
    expect(extracted.entities).toEqual([
      {_: 'messageEntityPre', language: 'ts', offset: 0, length: 13}
    ]);

    // Re-open editor on existing <pre> and change to empty language (plain pre)
    tooltip.showPreEditor();
    expect(tooltip.linkInput.value).toBe('ts');
    tooltip.linkInput.value = '';
    expect(tooltip.applyCodeBlock()).toBe(true);
    expect(preEl.dataset.language).toBe('');

    const plainExtracted = getRichValueWithCaret(input, true, false);
    expect(plainExtracted.entities).toEqual([
      {_: 'messageEntityPre', language: '', offset: 0, length: 13}
    ]);

    // Reject invalid language
    tooltip.showPreEditor();
    tooltip.linkInput.value = 'invalid language!';
    expect(tooltip.applyCodeBlock()).toBe(false);
    expect(tooltip.linkInput.classList.contains('error')).toBe(true);
  });
});

describe('Wave B5: Bulk Save Selected Media & Inline Copy Selected', () => {
  beforeEach(() => {
    copyTextToClipboardSpy.mockClear();
    downloadToDiscSpy.mockClear();
    toastNewSpy.mockClear();
    getPeerTitleSpy.mockClear();
  });

  afterEach(() => {
    document.body.replaceChildren();
    document.body.className = '';
  });

  it('renders inline Copy and conditional Download Selected Media buttons in ChatSelectionBar.vue', async() => {
    const subscribers = new Set();
    let snapshot = {
      isReport: false,
      isScheduled: false,
      length: 1,
      cantForward: false,
      cantDelete: false,
      cantSend: true,
      cantCopy: false,
      downloadableCount: 0
    };
    const controller = {
      getSnapshot: () => snapshot,
      subscribe(fn) {
        subscribers.add(fn);
        return () => subscribers.delete(fn);
      },
      update(patch) {
        snapshot = {...snapshot, ...patch};
        subscribers.forEach((fn) => fn(snapshot));
      }
    };

    const onCopy = vi.fn();
    const onDownload = vi.fn();
    const host = document.createElement('div');
    document.body.append(host);

    const handle = mountVueRegion({
      component: ChatSelectionBar,
      target: host,
      mode: VueRegionMode.PURE_VAPOR,
      props: {
        controller,
        onCancel: vi.fn(),
        onDelete: vi.fn(),
        onForward: vi.fn(),
        onSendNow: vi.fn(),
        onReport: vi.fn(),
        onCopy,
        onDownload
      }
    });

    await nextTick();
    const copyBtn = host.querySelector('[data-testid="selection-copy-btn"]');
    expect(copyBtn).not.toBeNull();
    expect(copyBtn.disabled).toBe(false);
    expect(host.querySelector('[data-testid="selection-download-btn"]')).toBeNull();

    copyBtn.click();
    expect(onCopy).toHaveBeenCalledTimes(1);

    controller.update({downloadableCount: 3});
    await nextTick();
    const downloadBtn = host.querySelector('[data-testid="selection-download-btn"]');
    expect(downloadBtn).not.toBeNull();
    expect(host.querySelector('[data-testid="selection-download-count"]')?.textContent?.trim()).toBe('3');

    downloadBtn.click();
    expect(onDownload).toHaveBeenCalledTimes(1);

    controller.update({cantCopy: true, downloadableCount: 0});
    await nextTick();
    expect(host.querySelector('[data-testid="selection-copy-btn"]').disabled).toBe(true);
    expect(host.querySelector('[data-testid="selection-download-btn"]')).toBeNull();

    handle.unmount();
  });

  it('evaluates downloadable selection messages accurately across photo/video/document/audio and noForwards', () => {
    const photoMsg = {_: 'message', mid: 1, pFlags: {}, media: {_: 'messageMediaPhoto', photo: {_: 'photo', id: 'p1'}}};
    const videoMsg = {_: 'message', mid: 2, pFlags: {}, media: {_: 'messageMediaDocument', document: {_: 'document', id: 'v1', type: 'video'}}};
    const docMsg = {_: 'message', mid: 3, pFlags: {}, media: {_: 'messageMediaDocument', document: {_: 'document', id: 'd1'}}};
    const audioMsg = {_: 'message', mid: 4, pFlags: {}, media: {_: 'messageMediaDocument', document: {_: 'document', id: 'a1', type: 'audio'}}};
    const textMsg = {_: 'message', mid: 5, pFlags: {}, message: 'hello'};

    expect(isDownloadableSelectionMessage(photoMsg, false)).toBe(true);
    expect(isDownloadableSelectionMessage(videoMsg, false)).toBe(true);
    expect(isDownloadableSelectionMessage(docMsg, false)).toBe(true);
    expect(isDownloadableSelectionMessage(audioMsg, false)).toBe(true);
    expect(isDownloadableSelectionMessage(textMsg, false)).toBe(false);

    // Protected chat blocks photos & videos while allowing regular documents
    expect(isDownloadableSelectionMessage(photoMsg, true)).toBe(false);
    expect(isDownloadableSelectionMessage(videoMsg, true)).toBe(false);
    expect(isDownloadableSelectionMessage(docMsg, true)).toBe(true);
  });

  it('wires ChatSelection.copySelected() and ChatSelection.downloadSelectedMedia() end-to-end', async() => {
    const peerId = 42..toPeerId(false);
    const messagesByMid = new Map([
      [10, {
        _: 'message',
        mid: 10,
        peerId,
        fromId: peerId,
        date: 1700000100,
        pFlags: {},
        message: 'First text',
        entities: []
      }],
      [11, {
        _: 'message',
        mid: 11,
        peerId,
        fromId: peerId,
        date: 1700000200,
        pFlags: {},
        message: 'Photo caption',
        media: {_: 'messageMediaPhoto', photo: {_: 'photo', id: 'photo-11'}}
      }],
      [12, {
        _: 'message',
        mid: 12,
        peerId,
        fromId: peerId,
        date: 1700000300,
        pFlags: {},
        message: '',
        media: {_: 'messageMediaDocument', document: {_: 'document', id: 'doc-12', type: 'audio'}}
      }]
    ]);

    const root = document.createElement('div');
    root.classList.add('bubbles-inner');
    const makeBubble = (mid) => {
      const bubble = document.createElement('div');
      bubble.className = 'bubble';
      bubble.dataset.mid = String(mid);
      bubble.dataset.peerId = String(peerId);
      root.append(bubble);
      return bubble;
    };
    const b10 = makeBubble(10);
    const b11 = makeBubble(11);
    const b12 = makeBubble(12);
    document.body.append(root);

    const bubbles = {
      getBubbleGroupedItems: () => [],
      getRenderedHistory: () => [],
      skippedMids: new Set(),
      getBubble: vi.fn(),
      lazyLoadQueue: {queueId: 7}
    };
    const input = {
      center: vi.fn().mockResolvedValue(undefined),
      chatInput: document.createElement('div'),
      inputContainer: document.createElement('div')
    };
    const chat = {peerId, input, bubbles, noForwards: false};
    const managers = ((__m) => { mockBackend({messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}}); return __m; })({
      appMessagesManager: {
        cantForwardDeleteMids: vi.fn().mockResolvedValue({cantForward: false, cantDelete: false}),
        getMessageFromStorage: vi.fn(async(_key, mid) => messagesByMid.get(mid))
      }
    });

    const selection = new ChatSelection(chat, bubbles, input, managers);
    selection.attachListeners(root, new ListenerSetter());

    selection.toggleByElement(b10);
    selection.toggleByElement(b11);
    selection.toggleByElement(b12);
    await new Promise((resolve) => setTimeout(resolve, 20));
    await nextTick();

    const snap = selection.selectionBarController.getSnapshot();
    expect(snap.cantCopy).toBe(false);
    expect(snap.downloadableCount).toBe(2);

    // Download selected media
    const started = await selection.downloadSelectedMedia();
    expect(started).toBe(2);
    expect(downloadToDiscSpy).toHaveBeenCalledTimes(2);
    expect(downloadToDiscSpy).toHaveBeenNthCalledWith(1, {
      media: {_: 'photo', id: 'photo-11'},
      queueId: 7
    });
    expect(downloadToDiscSpy).toHaveBeenNthCalledWith(2, {
      media: {_: 'document', id: 'doc-12', type: 'audio'},
      queueId: 7
    });
    expect(selection.isSelecting).toBe(false);

    // Re-select text messages and copy selected
    selection.toggleByElement(b10);
    selection.toggleByElement(b11);
    await new Promise((resolve) => setTimeout(resolve, 20));
    await nextTick();

    const copied = await selection.copySelected();
    expect(copied).toBe(true);
    expect(copyTextToClipboardSpy).toHaveBeenCalledTimes(1);
    const [copiedText] = copyTextToClipboardSpy.mock.calls[0];
    expect(copiedText).toContain('First text');
    expect(copiedText).toContain('Photo caption');
    expect(toastNewSpy).toHaveBeenCalledWith({langPackKey: 'TextCopied'});
    expect(selection.isSelecting).toBe(false);
  });
});
