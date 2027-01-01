import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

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

vi.mock('@components/singleTransition', () => ({
  default: ({element, className, forwards, onTransitionEnd}) => {
    element.classList.toggle(className, forwards);
    element.classList.toggle('forwards', forwards);
    onTransitionEnd?.();
  }
}));
vi.mock('@components/appNavigationController', () => ({
  default: {
    pushItem: vi.fn(),
    removeItem: vi.fn(),
    removeByType: vi.fn()
  }
}));
vi.mock('@components/scrollable', () => ({
  default: class Scrollable {
    constructor(el) {
      this.container = el;
      this.scrollPosition = 0;
    }
  }
}));
vi.mock('@environment/touchSupport', () => ({default: false}));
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

import userPreferences from '@lib/userPreferences';
import AutocompleteHelperController from '@components/chat/autocompleteHelperController';
import HashtagsHelper from '@components/chat/hashtagsHelper';
import {AUTO_COMPLETE_REG_EXP} from '@components/chat/input/shared';
import {composerAndAutocompleteMethods} from '@components/chat/input/composerAndAutocomplete';
import {
  MAX_RECENT_HASHTAGS,
  collectChatHistoryHashtags,
  extractComposerHashtags,
  extractHashtagsFromText,
  getRecentHashtags,
  matchHashtags,
  recordRecentHashtags,
  removeRecentHashtag
} from '@components/chat/hashtagsStore';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => {
      map.set(key, String(value));
    },
    removeItem: (key) => {
      map.delete(key);
    },
    clear: () => {
      map.clear();
    }
  };
}

describe('Hashtag Autocomplete Store', () => {
  let storage;

  beforeEach(() => {
    storage = createMemoryStorage();
    userPreferences.clear({storage});
  });

  afterEach(() => {
    userPreferences.clear({storage});
  });

  it('extracts accented Unicode hashtags and ignores bare # or mid-word/hex/URL hashes', () => {
    const text = [
      'Rotina: #Fotoproteção, #Ômega3 e #Colágeno (#UV) #Psoríase!',
      'Ignorar: # #! ##heading foo#bar color:#ff00aa https://example.com/#section',
      'Repetido: #fotoprotecao #uv'
    ].join(' ');

    expect(extractHashtagsFromText(text)).toEqual([
      'Fotoproteção',
      'Ômega3',
      'Colágeno',
      'UV',
      'Psoríase'
    ]);
    expect(extractHashtagsFromText('#')).toEqual([]);
    expect(extractHashtagsFromText('sem hashtags aqui')).toEqual([]);
  });

  it('excludes the active incomplete hashtag token at caret from composer candidates', () => {
    const fullText = 'Notas #Psoríase #ablah e depois #UV';
    const caretAfterAblah = fullText.indexOf('#ablah') + '#ablah'.length;
    expect(extractComposerHashtags(fullText, caretAfterAblah)).toEqual(['Psoríase', 'UV']);
  });

  it('persists, moves to front, deduplicates by NFKD key keeping latest casing, caps at 100, and removes tags', () => {
    recordRecentHashtags('Uso #Fotoproteção e #Colágeno', {storage});
    expect(getRecentHashtags({storage})).toEqual(['Fotoproteção', 'Colágeno']);

    recordRecentHashtags(['#Ômega3', '#fotoprotecao'], {storage});
    expect(getRecentHashtags({storage})).toEqual(['Ômega3', 'fotoprotecao', 'Colágeno']);

    removeRecentHashtag('COLAGENO', {storage});
    expect(getRecentHashtags({storage})).toEqual(['Ômega3', 'fotoprotecao']);

    const many = Array.from({length: 120}, (_, idx) => `#Tag${idx + 1}`);
    recordRecentHashtags(many, {storage});
    const stored = getRecentHashtags({storage});
    expect(stored).toHaveLength(MAX_RECENT_HASHTAGS);
    expect(stored[0]).toBe('Tag1');
    expect(stored[99]).toBe('Tag100');
  });

  it('returns [] for empty or bare # queries and ranks prefix ahead of substring (NFKD-insensitive)', () => {
    const candidates = ['Dermatologia', 'FotoEnvelhecimento', 'Fotoproteção', 'Ômega3', 'Colágeno', 'MicroFoto'];

    expect(matchHashtags('', candidates)).toEqual([]);
    expect(matchHashtags('#', candidates)).toEqual([]);
    expect(matchHashtags('# ', candidates)).toEqual([]);

    expect(matchHashtags('#f', candidates)).toEqual([
      'FotoEnvelhecimento',
      'Fotoproteção',
      'MicroFoto'
    ]);
    expect(matchHashtags('#foto', candidates)).toEqual([
      'FotoEnvelhecimento',
      'Fotoproteção',
      'MicroFoto'
    ]);
    expect(matchHashtags('#omega', candidates)).toEqual(['Ômega3']);
    expect(matchHashtags('#col', candidates)).toEqual(['Colágeno']);
    expect(matchHashtags('#f', candidates, {limit: 2})).toEqual([
      'FotoEnvelhecimento',
      'Fotoproteção'
    ]);
  });

  it('collects cached chat history hashtags synchronously without RPCs', () => {
    const messages = new Map([
      ['1_103', {mid: 103, message: 'Protocolo #Ablação hoje'}],
      ['1_102', {mid: 102, message: 'Sem tag'}],
      ['1_101', {mid: 101, message: 'Lembrete #Fotoproteção #UV'}]
    ]);
    const chat = {
      bubbles: {
        getRenderedHistory: () => ['1_103', '1_102', '1_101']
      },
      getMessage: (fullMid) => messages.get(fullMid)
    };

    expect(collectChatHistoryHashtags(chat)).toEqual(['Ablação', 'Fotoproteção', 'UV']);
  });
});

describe('HashtagsHelper UI & Composer Wiring', () => {
  let host;
  let storage;
  let controller;
  let insertAtCaret;
  let chatInput;
  let helper;

  beforeEach(() => {
    host = document.createElement('div');
    document.body.append(host);
    storage = createMemoryStorage();
    userPreferences.clear({storage});
    controller = new AutocompleteHelperController();
    insertAtCaret = vi.fn();
    chatInput = {
      insertAtCaret,
      chat: {
        bubbles: {
          getRenderedHistory: () => ['1_10']
        },
        getMessage: () => ({mid: 10, message: 'Histórico #Fotoproteção e #Ablação'})
      }
    };
    helper = new HashtagsHelper(host, controller, chatInput, {storage});
  });

  afterEach(() => {
    helper.destroy();
    userPreferences.clear({storage});
    document.body.replaceChildren();
  });

  it('never opens on bare #, opens on #f, and inserts #Fotoproteção on click or Enter/Tab', () => {
    recordRecentHashtags('#Colágeno #Ômega3', {storage});

    // CRITICAL: bare `#` must NOT trigger completion
    expect(helper.checkQuery('#', '#')).toBe(false);
    expect(helper.hidden).toBe(true);

    // 1+ char after `#` triggers completion from local chat history & recents
    expect(helper.checkQuery('#f', '#f')).toBe(true);
    expect(helper.hidden).toBe(false);
    const rows = host.querySelectorAll('.hashtag-autocomplete-row');
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain('#Fotoproteção');

    // Clicking the row inserts `#Fotoproteção ` and hides the helper
    rows[0].dispatchEvent(new MouseEvent('click', {bubbles: true}));
    expect(insertAtCaret).toHaveBeenCalledWith('#Fotoproteção ', undefined, true);
    expect(helper.hidden).toBe(true);

    // Mid-sentence query + Tab selection
    insertAtCaret.mockClear();
    expect(helper.checkQuery('#ab', '... #Psoríase #ab')).toBe(true);
    expect(helper.hidden).toBe(false);
    document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Tab', bubbles: true, cancelable: true}));
    expect(insertAtCaret).toHaveBeenCalledWith('#Ablação ', undefined, true);
    expect(helper.hidden).toBe(true);
  });

  it('renders remove button only on persisted recent tags and removes without inserting', () => {
    recordRecentHashtags('#Fotografia #Fotoproteção', {storage});

    expect(helper.checkQuery('#fo', '#fo', ['Fonte'])).toBe(true);
    const rows = [...host.querySelectorAll('.hashtag-autocomplete-row')];
    expect(rows.map((r) => r.dataset.hashtag)).toEqual(['Fotografia', 'Fotoproteção', 'Fonte']);

    // Persisted recents have remove buttons; history/extra-only tags do not
    expect(rows[0].querySelector('.hashtag-autocomplete-remove')).not.toBeNull();
    expect(rows[1].querySelector('.hashtag-autocomplete-remove')).not.toBeNull();
    expect(rows[2].querySelector('.hashtag-autocomplete-remove')).toBeNull();

    // Clicking × removes `#Fotografia` from storage and refreshes without inserting
    rows[0].querySelector('.hashtag-autocomplete-remove').dispatchEvent(new MouseEvent('click', {bubbles: true}));
    expect(insertAtCaret).not.toHaveBeenCalled();
    expect(getRecentHashtags({storage})).toEqual(['Fotoproteção']);
    const remaining = [...host.querySelectorAll('.hashtag-autocomplete-row')].map((r) => r.dataset.hashtag);
    expect(remaining).toEqual(['Fotoproteção', 'Fonte']);
  });

  it('hides when no matches or when the only match is already fully typed', () => {
    recordRecentHashtags('#Fotoproteção', {storage});

    expect(helper.checkQuery('#xyz', '#xyz')).toBe(false);
    expect(helper.hidden).toBe(true);

    // Accent-less `#fotoprotecao` still offers accented `#Fotoproteção`
    expect(helper.checkQuery('#fotoprotecao', '#fotoprotecao')).toBe(true);
    expect(helper.hidden).toBe(false);

    // Exact already-typed `#Fotoproteção` hides so Enter sends immediately
    expect(helper.checkQuery('#Fotoproteção', '#Fotoproteção')).toBe(false);
    expect(helper.hidden).toBe(true);
  });

  it('wires AUTO_COMPLETE_REG_EXP and checkAutocomplete cleanly for mid-sentence #tokens and bare #', async() => {
    expect('... #Psoríase #ablah'.match(AUTO_COMPLETE_REG_EXP)?.[2]).toBe('#ablah');
    expect('#'.match(AUTO_COMPLETE_REG_EXP)?.[2]).toBe('#');
    expect('hello #'.match(AUTO_COMPLETE_REG_EXP)?.[2]).toBe('#');
    expect('hello #f'.match(AUTO_COMPLETE_REG_EXP)?.[2]).toBe('#f');

    const emojiCheckQuery = vi.fn();
    const fakeComposer = {
      ...composerAndAutocompleteMethods,
      previousQuery: undefined,
      ephemeralComposer: true,
      autocompleteHelperController: controller,
      hashtagsHelper: helper,
      emojiHelper: {checkQuery: emojiCheckQuery, checkEmoticon: vi.fn()},
      chat: {
        appSettings: {
          emoji: {suggest: true},
          stickers: {suggest: 'none'}
        },
        canSend: vi.fn(async() => false)
      }
    };

    // Bare `#` does NOT open hashtagsHelper and does NOT leak to emojiHelper
    await fakeComposer.checkAutocomplete('texto #', 7, []);
    expect(helper.hidden).toBe(true);
    expect(emojiCheckQuery).not.toHaveBeenCalled();

    // Typing first char after `#` opens hashtagsHelper
    await fakeComposer.checkAutocomplete('texto #f', 8, []);
    expect(helper.hidden).toBe(false);
    expect(emojiCheckQuery).not.toHaveBeenCalled();
  });
});
