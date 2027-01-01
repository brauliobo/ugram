import {expect, test} from '../telegram';
import {registerWebPage} from '../../../src/tests/telegramApi/world/richText';

test('M13: reads formatted UTF-16/RTL/emoji text, expandable quotes, spoilers, code, math rich messages, Instant View, and link warnings', async({page, telegram, boot}) => {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100002'});
  const bobPeer = {_: 'peerUser', user_id: alice.id};

  const customEmojiDoc = telegram.world.files.document({
    mimeType: 'image/webp',
    bytes: telegram.world.files.sticker('🔥').file_reference.constructor.from(
      atob('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA=='),
      (c) => c.charCodeAt(0)
    ),
    attributes: [
      {_: 'documentAttributeImageSize', w: 512, h: 512},
      {_: 'documentAttributeCustomEmoji', pFlags: {}, alt: '🔥', stickerset: {_: 'inputStickerSetEmpty'}}
    ]
  });

  // 1. UTF-16 entity offsets mixed with surrogate-pair emoji (🎉, 👋, 🔥) and RTL text (שלום).
  const formattedText = '🎉 שלום 👋 bold secret code 🔥';
  telegram.world.send(bob.id, bobPeer, {
    text: formattedText,
    entities: [
      {_: 'messageEntityBold', offset: 11, length: 4},
      {_: 'messageEntitySpoiler', offset: 16, length: 6},
      {_: 'messageEntityCode', offset: 23, length: 4},
      {_: 'messageEntityCustomEmoji', offset: 28, length: 2, document_id: String(customEmojiDoc.id)}
    ]
  });

  // 2. Collapsible quote and JavaScript code block.
  const quoteLines = Array.from({length: 8}, (_, i) => `Quoted line ${i + 1} with enough content to overflow vertically`).join('\n');
  const codeText = 'const answer = 42;';
  const quoteAndCodeText = `${quoteLines}\n${codeText}`;
  telegram.world.send(bob.id, bobPeer, {
    text: quoteAndCodeText,
    entities: [
      {_: 'messageEntityBlockquote', pFlags: {collapsed: true}, offset: 0, length: quoteLines.length},
      {_: 'messageEntityPre', offset: quoteLines.length + 1, length: codeText.length, language: 'js'}
    ]
  });

  // 3. Rich message with Temml math label safety, collapsible details, IV link, and partial Read More page.
  const ivUrl = 'https://example.com/iv';
  const sentRich = telegram.world.send(bob.id, bobPeer, {
    text: 'Rich summary',
    richMessage: {
      _: 'richMessage',
      pFlags: {part: true},
      blocks: [
        {_: 'pageBlockTitle', text: {_: 'textPlain', text: 'Release notes'}},
        {
          _: 'pageBlockParagraph',
          text: {_: 'textUrl', url: ivUrl, webpage_id: '7001', text: {_: 'textPlain', text: 'Open IV'}}
        },
        {
          _: 'pageBlockDetails',
          pFlags: {},
          title: {_: 'textPlain', text: 'More details'},
          blocks: [{_: 'pageBlockParagraph', text: {_: 'textPlain', text: 'Nested detail text'}}]
        },
        {_: 'pageBlockPreformatted', text: {_: 'textPlain', text: 'a = b \\tag{1}\\label{electronHelpers}'}, language: 'math'},
        {_: 'pageBlockPreformatted', text: {_: 'textPlain', text: 'x = y \\tag{2}\\label{page-chats}'}, language: 'math'},
        {_: 'pageBlockPreformatted', text: {_: 'textPlain', text: 'p = q \\tag{3}\\label{eq}'}, language: 'math'},
        {_: 'pageBlockPreformatted', text: {_: 'textPlain', text: 'c = d \\tag{4}\\label{eq}'}, language: 'math'}
      ],
      photos: [],
      documents: []
    }
  });
  const aliceCopy = telegram.world.account(alice.id).messages.find((m) => m.uid === sentRich.message.uid);
  const fullRichMessage = {
    _: 'richMessage',
    pFlags: {},
    blocks: [
      {_: 'pageBlockTitle', text: {_: 'textPlain', text: 'Release notes'}},
      {_: 'pageBlockParagraph', text: {_: 'textPlain', text: 'Full article loaded'}}
    ],
    photos: [],
    documents: []
  };

  // 4. Instant View webpage, masked/suspicious link, and unsafe javascript: link.
  const ivWebPage = registerWebPage(telegram.world, {
    _: 'webPage',
    pFlags: {},
    id: '7001',
    url: ivUrl,
    display_url: 'example.com/iv',
    hash: 1,
    site_name: 'Example',
    title: 'IV Article',
    description: 'Instant View summary',
    cached_page: {
      _: 'page',
      pFlags: {v2: true},
      url: ivUrl,
      blocks: [
        {_: 'pageBlockTitle', text: {_: 'textPlain', text: 'IV Article'}},
        {_: 'pageBlockParagraph', text: {_: 'textPlain', text: 'Instant View opened'}}
      ],
      photos: [],
      documents: []
    }
  });

  const externalUrl = 'https://example.com/reader\'s-guide';
  telegram.world.send(bob.id, bobPeer, {
    text: externalUrl,
    entities: [{_: 'messageEntityUrl', offset: 0, length: externalUrl.length}]
  });

  const linksText = 'https://example.com/iv Masked BadLink https://xn--80ak6aa92e.com';
  telegram.world.send(bob.id, bobPeer, {
    text: linksText,
    entities: [
      {_: 'messageEntityUrl', offset: 0, length: 22},
      {_: 'messageEntityTextUrl', offset: 23, length: 6, url: 'https://evil.example/phish'},
      {_: 'messageEntityTextUrl', offset: 30, length: 7, url: 'javascript:alert(1)'},
      {_: 'messageEntityUrl', offset: 38, length: 26}
    ],
    media: {_: 'messageMediaWebPage', pFlags: {}, webpage: ivWebPage}
  });

  await boot([alice]);
  await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();

  // Check UTF-16 formatting offsets, RTL text, custom emoji, and interactive spoiler.
  const formattedBubble = page.locator('.bubble', {hasText: 'bold'});
  await expect(formattedBubble.locator('strong')).toHaveText('bold');
  await expect(formattedBubble.locator('.spoiler-text')).toHaveText('secret');
  await expect(formattedBubble.locator('code.monospace-text')).toHaveText('code');
  await expect(formattedBubble.locator('custom-emoji-element')).toHaveCount(1);
  expect(telegram.requestsOf('messages.getCustomEmojiDocuments').length).toBeGreaterThan(0);

  const spoilerCanvas = formattedBubble.locator('.message-spoiler-overlay__canvas');
  await expect(spoilerCanvas).toBeAttached();
  await formattedBubble.locator('.spoiler').click();
  await expect(spoilerCanvas).toHaveClass(/message-spoiler-overlay__canvas--hidden/);

  // Check collapsible quote expansion and JS code block wrap toggle.
  const quoteBubble = page.locator('.bubble', {hasText: 'Quoted line 1'});
  const collapsibleQuote = quoteBubble.locator('.quote-like-collapsable');
  await expect(collapsibleQuote).toHaveClass(/is-truncated/);
  await collapsibleQuote.click();
  await expect(collapsibleQuote).toHaveClass(/is-expanded/);

  const codeBlock = quoteBubble.locator('pre.code');
  await expect(codeBlock.locator('.code-header-name')).toHaveText('JavaScript');
  await codeBlock.locator('.code-header-toggle-wrap').click();
  await expect(codeBlock).toHaveClass(/is-scrollable/);

  // Check rich message details, namespaced Temml math labels (no global/app-id collisions, distinct duplicate labels), and Read More retry + browser view.
  const richBubble = page.locator('.bubble', {hasText: 'Release notes'});
  await expect(richBubble.locator('math')).toHaveCount(4);
  await expect(richBubble.locator('math [id]').first()).toBeAttached();
  expect(await page.evaluate(() => document.getElementById('electronHelpers'))).toBeNull();
  expect(await page.evaluate(() => document.getElementById('page-chats')?.className || '')).toContain('page');
  const labelledIds = await richBubble.locator('math [id]').evaluateAll((els) => els.map((e) => e.id));
  expect(labelledIds[0]).toMatch(/^tml-label-\d+-electronHelpers$/);
  expect(new Set(labelledIds).size).toBe(labelledIds.length);

  const detailsBtn = richBubble.locator('button', {hasText: 'More details'});
  await expect(detailsBtn).toHaveAttribute('aria-expanded', 'false');
  await detailsBtn.click();
  await expect(detailsBtn).toHaveAttribute('aria-expanded', 'true');
  await expect(richBubble).toContainText('Nested detail text');

  // Fail once on getRichMessage, then succeed cleanly when clicked again.
  telegram.failNext('messages.getRichMessage', 'MESSAGE_ID_INVALID');
  await richBubble.locator('button', {hasText: 'Read More'}).click();
  await expect.poll(() => telegram.requestsOf('messages.getRichMessage').length).toBe(1);
  aliceCopy.richMessage = fullRichMessage;
  await richBubble.locator('button', {hasText: 'Read More'}).click();
  const ivBrowser = page.locator('[data-testid="in-app-browser"]');
  await expect(ivBrowser).toContainText('Full article loaded');
  await ivBrowser.locator('button').first().click();
  await expect(ivBrowser).toBeHidden();

  // Check Instant View link in rich message fetches webpage via messages.getWebPage and renders Instant View.
  await richBubble.locator('a', {hasText: 'Open IV'}).click();
  await expect(ivBrowser).toContainText('Instant View opened');
  expect(telegram.requestsOf('messages.getWebPage').length).toBeGreaterThan(0);
  await ivBrowser.locator('button').first().click();
  await expect(ivBrowser).toBeHidden();

  // Check unsafe javascript: link, masked URL warning popup, and suspicious punycode URL warning popup.
  const externalLink = page.locator('.bubble a', {hasText: externalUrl});
  await expect(externalLink).toHaveAttribute('href', externalUrl);
  await expect(externalLink).toHaveAttribute('target', '_blank');
  await expect(externalLink).toHaveAttribute('rel', 'noopener noreferrer');

  const linksBubble = page.locator('.bubble', {hasText: 'Masked'});
  await expect(linksBubble.locator('a', {hasText: 'BadLink'})).not.toHaveAttribute('href', /^javascript:/i);
  await linksBubble.locator('a', {hasText: 'Masked'}).click();
  await expect(page.locator('.popup-masked-url.active')).toContainText('https://evil.example/phish');
  await page.locator('.popup-masked-url.active button', {hasText: 'Cancel'}).click();
  await expect(page.locator('.popup-masked-url.active')).toHaveCount(0);

  await linksBubble.locator('a', {hasText: 'xn--80ak6aa92e.com'}).click();
  await expect(page.locator('.popup-masked-url.active')).toBeVisible();
});
