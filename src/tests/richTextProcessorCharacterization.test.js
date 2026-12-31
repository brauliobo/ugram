import {describe, expect, it, vi} from 'vitest';

vi.mock('@components/wrappers/photoTsx', () => ({default: () => document.createElement('div')}));
vi.mock('@components/wrappers/videoTsx', () => ({default: () => document.createElement('div')}));
vi.mock('@components/wrappers/documentTsx', () => ({default: () => document.createElement('div')}));
vi.mock('@components/slideshow', () => ({default: () => document.createElement('div')}));
vi.mock('@components/geoPin', () => ({default: () => document.createElement('div')}));

import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import parseEntities from '@lib/richTextProcessor/parseEntities';
import parseMarkdown from '@lib/richTextProcessor/parseMarkdown';
import mergeEntities from '@lib/richTextProcessor/mergeEntities';
import combineSameEntities from '@lib/richTextProcessor/combineSameEntities';
import findConflictingEntity from '@lib/richTextProcessor/findConflictingEntity';
import sortEntities from '@lib/richTextProcessor/sortEntities';
import {sliceTextWithEntities} from '@lib/richTextProcessor/sliceTextWithEntities';
import wrapPlainText from '@lib/richTextProcessor/wrapPlainText';
import wrapTextWithEntities from '@lib/richTextProcessor/wrapTextWithEntities';
import {concatTextsWithEntities} from '@lib/richTextProcessor/concatTextsWithEntities';
import getEmojiEntityFromEmoji from '@lib/richTextProcessor/getEmojiEntityFromEmoji';
import {getMessageEntityForEmojiWithDocId} from '@lib/richTextProcessor/getMessageEntityFromDocIdOrEmoji';
import wrapTelegramRichText from '@lib/richTextProcessor/wrapTelegramRichText';
import inlineMarkdownToRichText from '@lib/richTextProcessor/inlineMarkdownToRichText';
import parseMarkdownToPage from '@lib/richTextProcessor/parseMarkdownToPage';
import {flattenRichMessageSummary, isRichMessagePart, richMessageToPage} from '@lib/richMessage';
import {renderBlock, richTextToString} from '@components/instantView';

function fragmentToHtml(fragment) {
  const div = document.createElement('div');
  div.append(fragment);
  return div.innerHTML;
}

describe('W1 characterization: wrapRichText DOM & nesting', () => {
  it('renders nested formatting entities (bold, italic, underline, strike, spoiler, link)', () => {
    const text = 'Hello bold italic link secret';
    const entities = [
      {_: 'messageEntityBold', offset: 6, length: 11},
      {_: 'messageEntityItalic', offset: 11, length: 6},
      {_: 'messageEntityUnderline', offset: 11, length: 6},
      {_: 'messageEntityTextUrl', offset: 18, length: 4, url: 'https://example.com'},
      {_: 'messageEntityStrike', offset: 18, length: 4},
      {_: 'messageEntitySpoiler', offset: 23, length: 6}
    ];
    sortEntities(entities);
    const html = fragmentToHtml(wrapRichText(text, {entities}));
    expect(html).toBe(
      'Hello <strong>bold <em><u>italic</u></em></strong> ' +
      '<a class="anchor-url" href="https://example.com" target="_blank" rel="noopener noreferrer" onclick="showMaskedAlert(this)"><del>link</del></a> ' +
      '<span class="spoiler"><span class="spoiler-text">secret</span></span>'
    );
  });

  it('renders code, pre with language, and inline pre in noLinebreaks mode', () => {
    const text = 'Use `x` and\nconst a = 1;\nafter';
    const entities = [
      {_: 'messageEntityCode', offset: 4, length: 3},
      {_: 'messageEntityLinebreak', offset: 11, length: 1},
      {_: 'messageEntityPre', offset: 12, length: 12, language: 'js'},
      {_: 'messageEntityLinebreak', offset: 24, length: 1}
    ];
    const html = fragmentToHtml(wrapRichText(text, {entities}));
    expect(html).toContain('<code class="monospace-text">`x`</code>');
    expect(html).toContain('<pre class="quote-like quote-like-border code">');
    expect(html).toContain('<code class="code-code">const a = 1;</code>');
    expect(html).toContain('after');

    const draftHtml = fragmentToHtml(wrapRichText(text, {entities, wrappingDraft: true}));
    expect(draftHtml).toContain('data-markup="markup-monospace"');
    expect(draftHtml).toContain('data-language="js"');
  });

  it('renders blockquotes (normal, collapsed draft, inline)', () => {
    const text = 'Quote line\nNext';
    const entities = [
      {_: 'messageEntityBlockquote', offset: 0, length: 10, pFlags: {collapsed: true}},
      {_: 'messageEntityLinebreak', offset: 10, length: 1}
    ];
    const draftHtml = fragmentToHtml(wrapRichText(text, {entities, wrappingDraft: true}));
    expect(draftHtml).toBe(
      '<span style="font-family: markup-quote;" class="is-markup quote-like quote-like-border quote-like-icon" data-markup="markup-quote" data-collapsed="1" dir="auto">Quote line</span>Next'
    );

    const inlineHtml = fragmentToHtml(wrapRichText(text, {entities, noLinebreaks: true}));
    expect(inlineHtml).toBe('<span class="quote-inline">Quote line</span>\nNext');
  });

  it('renders URLs, mentions, mention names, hashtags, cashtags, emails, phones, and bot commands', () => {
    const text = '@alice @bob https://t.me/test #news $TON a@b.co +12345 /start@mybot';
    const entities = [
      {_: 'messageEntityMention', offset: 0, length: 6},
      {_: 'messageEntityMentionName', offset: 7, length: 4, user_id: 42},
      {_: 'messageEntityUrl', offset: 12, length: 17},
      {_: 'messageEntityHashtag', offset: 30, length: 5},
      {_: 'messageEntityCashtag', offset: 36, length: 4},
      {_: 'messageEntityEmail', offset: 41, length: 6},
      {_: 'messageEntityPhone', offset: 48, length: 6},
      {_: 'messageEntityBotCommand', offset: 55, length: 12}
    ];
    const html = fragmentToHtml(wrapRichText(text, {
      entities,
      passEntities: {messageEntityBotCommand: true}
    }));
    expect(html).toContain('class="mention"');
    expect(html).toContain('data-follow="42"');
    expect(html).toContain('href="https://t.me/test"');
    expect(html).toContain('class="anchor-hashtag"');
    expect(html).toContain('hashtag=%24TON');
    expect(html).toContain('href="mailto:a@b.co"');
    expect(html).toContain('href="tel:+12345"');
    expect(html).toContain('tg://bot_command?command=start&amp;amp;bot=mybot');
  });

  it('renders custom emoji placeholders in draft mode and swallows inner emoji entity', () => {
    const text = 'Hi 😀!';
    const entities = [
      {_: 'messageEntityCustomEmoji', offset: 3, length: 2, document_id: '999999', w: 20, h: 20},
      {_: 'messageEntityEmoji', offset: 3, length: 2, unicode: '1f600'}
    ];
    const html = fragmentToHtml(wrapRichText(text, {entities, wrappingDraft: true}));
    expect(html).toContain('class="custom-emoji-placeholder"');
    expect(html).toContain('data-doc-id="999999"');
    expect(html).toContain('alt="😀"');
  });

  it('renders formatted dates, diffs, highlights, sub/sup, anchor, and caret', () => {
    const text = 'date ins del rep hi sub sup anc';
    const entities = [
      {_: 'messageEntityFormattedDate', offset: 0, length: 4, date: 1700000000, pFlags: {short_date: true}},
      {_: 'messageEntityDiffInsert', offset: 5, length: 3},
      {_: 'messageEntityDiffDelete', offset: 9, length: 3},
      {_: 'messageEntityDiffReplace', offset: 13, length: 3, old_text: 'old'},
      {_: 'messageEntityHighlight', offset: 17, length: 2},
      {_: 'messageEntitySubscript', offset: 20, length: 3},
      {_: 'messageEntitySuperscript', offset: 24, length: 3},
      {_: 'messageEntityAnchor', offset: 28, length: 3, name: 'sec-1'},
      {_: 'messageEntityCaret', offset: 31, length: 0}
    ];
    const html = fragmentToHtml(wrapRichText(text, {entities}));
    expect(html).toContain('class="formatted-date"');
    expect(html).toContain('data-original-text="date"');
    expect(html).toContain('<span class="markup-diff-insert">ins</span>');
    expect(html).toContain('<span class="markup-diff-delete">del</span>');
    expect(html).toContain('<span><span class="markup-diff-delete">old</span><span class="markup-diff-insert">rep</span></span>');
    expect(html).toContain('<i class="text-highlight">hi</i>');
    expect(html).toContain('<sub>sub</sub>');
    expect(html).toContain('<sup>sup</sup>');
    expect(html).toContain('<span id="sec-1">anc</span>');
    expect(html).toContain('<span class="composer-sel"></span>');
  });
});

describe('W1 characterization: entity parsing, merging, conflicts, and slicing', () => {
  it('parseEntities produces exact TL entities for mixed text', () => {
    const text = 'Hi @alice https://example.com test@mail.com #tag $BTC /cmd 1:23 x\n😀';
    const entities = parseEntities(text);
    expect(entities.map((e) => ({_: e._, offset: e.offset, length: e.length}))).toEqual([
      {_: 'messageEntityMention', offset: 3, length: 6},
      {_: 'messageEntityUrl', offset: 10, length: 19},
      {_: 'messageEntityEmail', offset: 30, length: 13},
      {_: 'messageEntityHashtag', offset: 44, length: 4},
      {_: 'messageEntityCashtag', offset: 49, length: 4},
      {_: 'messageEntityBotCommand', offset: 54, length: 4},
      {_: 'messageEntityTimestamp', offset: 59, length: 4},
      {_: 'messageEntityLinebreak', offset: 65, length: 1},
      {_: 'messageEntityEmoji', offset: 66, length: 2}
    ]);
  });

  it('parseMarkdown parses inline styles, pre, links, and combines adjacent same entities', () => {
    const [text, entities] = parseMarkdown('**bold** __ital__ ~~del~~ _-_und_-_ ||sp|| `code` [link](https://a.co)');
    expect(text).toBe('bold ital del und sp code link');
    expect(entities).toEqual([
      {_: 'messageEntityBold', offset: 0, length: 4},
      {_: 'messageEntityItalic', offset: 5, length: 4},
      {_: 'messageEntityStrike', offset: 10, length: 3},
      {_: 'messageEntityUnderline', offset: 14, length: 3},
      {_: 'messageEntitySpoiler', offset: 18, length: 2},
      {_: 'messageEntityCode', offset: 21, length: 4},
      {_: 'messageEntityTextUrl', url: 'https://a.co', offset: 26, length: 4}
    ]);
  });

  it('findConflictingEntity and mergeEntities enforce single-entity and quote exception rules', () => {
    const code = {_: 'messageEntityCode', offset: 0, length: 10};
    const boldInside = {_: 'messageEntityBold', offset: 2, length: 4};
    const quoteInside = {_: 'messageEntityBlockquote', offset: 2, length: 4};
    const emojiInside = {_: 'messageEntityEmoji', offset: 2, length: 2, unicode: '1f600'};

    expect(findConflictingEntity([code], boldInside)).toBe(code);
    expect(findConflictingEntity([code], quoteInside)).toBeUndefined();
    expect(findConflictingEntity([code], emojiInside)).toBeUndefined();

    const pre = {_: 'messageEntityPre', offset: 0, length: 10, language: ''};
    expect(findConflictingEntity([pre], quoteInside)).toBe(pre);

    const merged = mergeEntities([code], [boldInside, emojiInside]);
    expect(merged).toEqual([code, emojiInside]);
  });

  it('combineSameEntities merges adjacent compatible entities and keeps incompatible ones separate', () => {
    const entities = [
      {_: 'messageEntityBold', offset: 0, length: 3},
      {_: 'messageEntityBold', offset: 3, length: 4},
      {_: 'messageEntityPre', offset: 8, length: 2, language: 'js'},
      {_: 'messageEntityPre', offset: 10, length: 3, language: 'js'},
      {_: 'messageEntityPre', offset: 13, length: 2, language: 'py'},
      {_: 'messageEntityFormattedDate', offset: 20, length: 2, date: 100, pFlags: {short_date: true}},
      {_: 'messageEntityFormattedDate', offset: 22, length: 2, date: 100, pFlags: {short_date: true}},
      {_: 'messageEntityFormattedDate', offset: 24, length: 2, date: 100, pFlags: {long_date: true}}
    ];
    combineSameEntities(entities);
    expect(entities).toEqual([
      {_: 'messageEntityBold', offset: 0, length: 7},
      {_: 'messageEntityPre', offset: 8, length: 5, language: 'js'},
      {_: 'messageEntityPre', offset: 13, length: 2, language: 'py'},
      {_: 'messageEntityFormattedDate', offset: 20, length: 4, date: 100, pFlags: {short_date: true}},
      {_: 'messageEntityFormattedDate', offset: 24, length: 2, date: 100, pFlags: {long_date: true}}
    ]);
  });

  it('sliceTextWithEntities clips formatting, drops split atomic entities, and preserves zero-length caret', () => {
    const entities = [
      {_: 'messageEntityBold', offset: 0, length: 10},
      {_: 'messageEntityMention', offset: 2, length: 6},
      {_: 'messageEntityCaret', offset: 5, length: 0}
    ];
    const sliced = sliceTextWithEntities('01@alice89', entities, 4, 9);
    expect(sliced.text).toBe('lice8');
    expect(sliced.entities).toEqual([
      {_: 'messageEntityBold', offset: 0, length: 5},
      {_: 'messageEntityCaret', offset: 1, length: 0}
    ]);
  });

  it('helper builders (plain, textWithEntities, concat, emoji) produce expected shapes', () => {
    expect(wrapPlainText('hi secret', [{_: 'messageEntitySpoiler', offset: 3, length: 6}])).toMatch(/^hi /);
    expect(wrapPlainText('hi secret', [{_: 'messageEntitySpoiler', offset: 3, length: 6}])).not.toBe('hi secret');
    expect(getEmojiEntityFromEmoji('😀')).toEqual({
      _: 'messageEntityEmoji',
      offset: 0,
      length: 2,
      unicode: '1f600'
    });
    expect(getMessageEntityForEmojiWithDocId({docId: '123', emoji: '😀'})).toEqual({
      _: 'messageEntityCustomEmoji',
      document_id: '123',
      length: 2,
      offset: 0
    });
    expect(concatTextsWithEntities([
      {_: 'textWithEntities', text: 'ab', entities: [{_: 'messageEntityBold', offset: 0, length: 2}]},
      {_: 'textWithEntities', text: 'cd', entities: [{_: 'messageEntityItalic', offset: 0, length: 2}]}
    ])).toEqual({
      _: 'textWithEntities',
      text: 'abcd',
      entities: [
        {_: 'messageEntityBold', offset: 0, length: 2},
        {_: 'messageEntityItalic', offset: 2, length: 2}
      ]
    });
    const wrapped = wrapTextWithEntities({_: 'textWithEntities', text: 'hi 😀', entities: [{_: 'messageEntityBold', offset: 0, length: 2}]});
    expect(wrapped._).toBe('textWithEntities');
    expect(wrapped.entities).toEqual([
      {_: 'messageEntityBold', offset: 0, length: 2},
      {_: 'messageEntityEmoji', offset: 3, length: 2, unicode: '1f600'}
    ]);
  });
});

describe('W1 characterization: RichText, Markdown->Page, Instant View, and RichMessage', () => {
  it('wrapTelegramRichText converts nested Telegram RichText nodes into TextWithEntities', () => {
    const rt = {
      _: 'textConcat',
      texts: [
        {_: 'textBold', text: {_: 'textPlain', text: 'Bold'}},
        {_: 'textPlain', text: ' '},
        {_: 'textUrl', url: 'https://t.me/s/test', webpage_id: '55', text: {_: 'textPlain', text: 'IV'}},
        {_: 'textPlain', text: ' '},
        {_: 'textCustomEmoji', document_id: '777', alt: '🔥'},
        {_: 'textPlain', text: ' '},
        {_: 'textAnchor', name: 'top', text: {_: 'textPlain', text: 'A'}},
        {_: 'textDate', date: 1700000000, pFlags: {short_date: true}, text: {_: 'textPlain', text: 'D'}}
      ]
    };
    const res = wrapTelegramRichText(rt, {randomId: 'r-'});
    expect(res._).toBe('textWithEntities');
    expect(res.text).toBe('Bold IV 🔥 AD');
    expect(res.entities).toEqual([
      {_: 'messageEntityBold', offset: 0, length: 4},
      {_: 'messageEntityTextUrl', offset: 5, length: 2, url: 'tg://iv?url=https%3A%2F%2Ft.me%2Fs%2Ftest', safe: true},
      {_: 'messageEntityCustomEmoji', document_id: '777', offset: 8, length: 2},
      {_: 'messageEntityEmoji', offset: 8, length: 2, unicode: '1f525'},
      {_: 'messageEntityAnchor', offset: 11, length: 1, name: 'r-top'},
      {_: 'messageEntityFormattedDate', pFlags: {short_date: true}, offset: 12, length: 1, date: 1700000000}
    ]);
  });

  it('inlineMarkdownToRichText and parseMarkdownToPage produce expected page structure', () => {
    const inline = inlineMarkdownToRichText('Hello **bold** and *em* and <sub>2</sub>');
    expect(inline).toEqual({
      _: 'textConcat',
      texts: [
        {_: 'textPlain', text: 'Hello '},
        {_: 'textBold', text: {_: 'textPlain', text: 'bold'}},
        {_: 'textPlain', text: ' and '},
        {_: 'textItalic', text: {_: 'textPlain', text: 'em'}},
        {
          _: 'textConcat',
          texts: [
            {_: 'textPlain', text: ' and '},
            {_: 'textSubscript', text: {_: 'textPlain', text: '2'}}
          ]
        }
      ]
    });

    const page = parseMarkdownToPage([
      '# Title',
      '',
      '## Section',
      '',
      '- [x] done',
      '  - nested',
      '',
      '> quote text',
      '>',
      '> — Author',
      '',
      '| A | B |',
      '| :---: | ---: |',
      '| 1 | 2 |'
    ].join('\n'), 'https://example.com');

    expect(page._).toBe('page');
    expect(page.blocks.map((b) => b._)).toEqual([
      'pageBlockTitle',
      'pageBlockAnchor',
      'pageBlockHeader',
      'pageBlockList',
      'pageBlockBlockquote',
      'pageBlockTable'
    ]);
    expect(richTextToString(page.blocks[0].text)).toBe('Title');
  });

  it('InstantView renderBlock renders core block types consistently', () => {
    const page = parseMarkdownToPage('# Heading\n\nParagraph text\n\n---\n\n> Quoted\n\n- item 1');
    const context = {page, webPageId: '1', randomId: 'iv-test-'};
    const rendered = page.blocks.map((b) => {
      const el = renderBlock(b, context);
      return el.outerHTML;
    });
    expect(rendered[0]).toContain('<h1');
    expect(rendered[0]).toContain('Heading');
    expect(rendered[1]).toContain('<p');
    expect(rendered[1]).toContain('Paragraph text');
    expect(rendered[2]).toContain('<div');
    expect(rendered[3]).toContain('<blockquote');
    expect(rendered[3]).toContain('Quoted');
    expect(rendered[4]).toContain('<ul');
    expect(rendered[4]).toContain('item 1');
  });

  it('richMessageToPage, isRichMessagePart, and flattenRichMessageSummary preserve summary behavior', () => {
    const rm = {
      _: 'richMessage',
      pFlags: {rtl: true, part: true},
      blocks: [
        {_: 'pageBlockTitle', text: {_: 'textPlain', text: 'Doc'}},
        {_: 'pageBlockParagraph', text: {_: 'textBold', text: {_: 'textPlain', text: 'Body'}}}
      ],
      photos: [],
      documents: []
    };
    expect(isRichMessagePart(rm)).toBe(true);
    const page = richMessageToPage(rm);
    expect(page._).toBe('page');
    expect(page.pFlags).toEqual({rtl: true, part: true});
    const summary = flattenRichMessageSummary(rm);
    expect(summary).toEqual({
      _: 'textWithEntities',
      text: 'Doc\nBody',
      entities: [{_: 'messageEntityBold', offset: 4, length: 4}]
    });
  });
});
