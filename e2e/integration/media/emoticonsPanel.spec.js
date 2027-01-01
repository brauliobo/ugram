import {expect, test} from '../telegram';

test('V07: browse emoji, sticker and GIF tabs, pick skin tone, search, favourite, save and send', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});

  world.stickers.addSet({
    title: 'Party Pack',
    shortName: 'party_pack',
    stickers: [
      {alt: '🥳', keywords: ['party']},
      {alt: '🐱', keywords: ['cat']}
    ]
  });
  world.stickers.addEmojiGroup({title: 'Mood', emoticons: ['😀', '👍']});
  world.stickers.addGif({keywords: ['happy'], saved: true});
  world.stickers.addGif({keywords: ['rocket'], saved: false});
  world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'React or send stickers'});

  await boot([alice]);

  await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();
  await expect(page.locator('.bubble', {hasText: 'React or send stickers'})).toBeVisible();

  const toggleEmoticons = page.locator('.chat.active .btn-icon.toggle-emoticons');
  await toggleEmoticons.click();
  const dropdown = page.getByTestId('emoticons-dropdown');
  await expect(dropdown).toBeVisible();

  // 1. Emoji tab: open skin-tone picker, pick a tone, insert and send emoji message.
  const emojiPanel = dropdown.locator('#content-emoji');
  const thumbsUp = emojiPanel.locator('.super-emoji-regular').filter({hasText: '👍'}).or(
    emojiPanel.locator('.super-emoji-regular:has([alt="👍"])')
  ).first();
  await expect(thumbsUp).toBeVisible();
  await thumbsUp.click({button: 'right'});

  const tonePicker = page.locator('.emoji-tone-picker.is-visible');
  await expect(tonePicker).toBeVisible();
  await tonePicker.locator('.emoji-tone-picker-button').nth(1).click();
  await expect(tonePicker).toHaveCount(0);

  const tonedThumb = emojiPanel.locator('.super-emoji-regular').filter({hasText: '👍🏻'}).or(
    emojiPanel.locator('.super-emoji-regular:has([alt="👍🏻"])')
  ).first();
  await expect(tonedThumb).toBeVisible();
  await tonedThumb.click();
  const messageInput = page.locator('.chat.active .input-message-input[contenteditable="true"]:not(.input-field-input-fake)');
  await expect.poll(() => messageInput.evaluate((el) => el.innerText.includes('👍🏻') || Boolean(el.querySelector('img[alt="👍🏻"]')))).toBe(true);
  const sendBtn = page.locator('.chat.active .btn-send');
  await expect(sendBtn).toHaveAttribute('aria-label', 'Send Message');
  await sendBtn.click();
  await expect.poll(() => telegram.requestsOf('messages.sendMessage').length).toBe(1);
  await expect(page.locator('.chat.active .bubble.is-out').last()).toBeVisible();

  // 2. Stickers tab: browse installed pack, favourite sticker, search stickers, send, verify recents.
  await toggleEmoticons.click();
  await expect(dropdown).toBeVisible();
  await dropdown.getByTestId('emoticons-tab-stickers').click();

  const stickersPanel = dropdown.locator('#content-stickers');
  await expect(stickersPanel).toContainText('Party Pack');
  const firstSticker = stickersPanel.locator('.emoticons-categories-container .media-sticker-wrapper').first();
  await expect(firstSticker).toBeVisible();

  await firstSticker.click({button: 'right'});
  const ctxMenu = page.locator('.btn-menu.contextmenu.active');
  await expect(ctxMenu).toBeVisible();
  await ctxMenu.locator('.btn-menu-item', {hasText: /Add to Favorites/i}).click();
  await expect(ctxMenu).toHaveCount(0);
  expect(telegram.requestsOf('messages.faveSticker').length).toBeGreaterThan(0);
  const toast = page.locator('.toast');
  await expect(toast).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(toast).toHaveCount(0);

  // Search for "party" sticker inside stickers inline search, then send it.
  const stickerSearchInput = stickersPanel.locator('.emoticons-search-input');
  await expect(stickerSearchInput).toBeVisible();
  await stickerSearchInput.fill('party');
  const searchResultSticker = stickersPanel.locator('.emoticons-search-results .media-sticker-wrapper').first();
  await expect(searchResultSticker).toBeVisible();
  await searchResultSticker.click();

  await expect.poll(() => telegram.requestsOf('messages.sendMedia').length).toBe(1);
  await expect.poll(() => telegram.requestsOf('messages.saveRecentSticker').length).toBe(1);
  await expect(dropdown).toBeHidden();
  await expect(page.locator('.chat.active .bubble.is-out .media-sticker-wrapper')).toBeVisible();

  // Reopen stickers tab, clear search, and confirm Favorites and Recents updated.
  await toggleEmoticons.click();
  await expect(dropdown).toBeVisible();
  await dropdown.getByTestId('emoticons-tab-stickers').click();
  await stickerSearchInput.fill('');
  await expect(stickersPanel.locator('.emoji-category', {hasText: /Favorites/i}).locator('.media-sticker-wrapper')).toHaveCount(1);
  await expect(stickersPanel.locator('.emoji-category', {hasText: /^Recent/}).locator('.media-sticker-wrapper')).toHaveCount(1);

  // 3. GIFs tab: view saved GIFs, search via @gif inline bot, save search GIF, send GIF.
  await dropdown.getByTestId('emoticons-tab-gifs').click();
  const gifsPanel = dropdown.locator('#content-gifs');
  await expect(gifsPanel.locator('.gifs-masonry .gif').first()).toBeVisible();

  const gifSearchInput = gifsPanel.locator('.emoticons-search-input');
  await gifSearchInput.fill('rocket');
  await expect.poll(() => telegram.requestsOf('messages.getInlineBotResults').length).toBeGreaterThan(0);
  const searchedGif = gifsPanel.locator('.emoticons-search-results .gif').first();
  await expect(searchedGif).toBeVisible();

  await searchedGif.click({button: 'right'});
  await expect(ctxMenu).toBeVisible();
  await ctxMenu.locator('.btn-menu-item', {hasText: /Add to GIFs/i}).click();
  await expect(ctxMenu).toHaveCount(0);
  expect(telegram.requestsOf('messages.saveGif').length).toBeGreaterThan(0);
  await expect(toast).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(toast).toHaveCount(0);

  await searchedGif.click();
  await expect.poll(() => telegram.requestsOf('messages.sendMedia').length).toBe(2);
  await expect(page.locator('.chat.active .bubble.is-out video.media-video').first()).toBeVisible();
});
