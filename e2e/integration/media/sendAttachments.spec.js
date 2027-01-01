import {expect, test} from '../telegram';
import {makeJpeg, makeMp4} from '../../../src/tests/telegramApi/world/mediaBytes';

test('M10: paste a photo, pick a mixed album, drop a file and cancel an upload from another tab', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Share your photos'});
  const url = await boot([alice]);
  const row = page.locator('.chatlist-chat', {hasText: 'Bob'});
  await row.click();
  const chat = page.locator('.chat.active');
  const popup = page.locator('.popup-new-media');
  const input = '.input-message-input[contenteditable="true"]:not(.input-field-input-fake)';
  const send = async(caption) => {
    await popup.locator(input).fill(caption);
    await popup.locator('.simple-message-input-confirm').click();
    await expect(popup).toHaveCount(0);
    const bubble = chat.locator('.bubble.is-out', {hasText: caption});
    await expect(bubble).toBeVisible();
    return bubble;
  };
  const image = makeJpeg({width: 320, height: 240});
  await chat.locator(input).focus();
  await chat.locator(input).evaluate((el, bytes) => {
    const clipboardData = new DataTransfer();
    clipboardData.items.add(new File([new Uint8Array(bytes)], 'pasted.jpg', {type: 'image/jpeg'}));
    el.dispatchEvent(new ClipboardEvent('paste', {clipboardData, bubbles: true, cancelable: true}));
  }, Array.from(image));
  await expect(popup.locator('.popup-item-media img')).toBeVisible();
  const photo = await send('First photo');
  await expect(photo.locator('img.media-photo').last()).toBeVisible();
  await expect.poll(() => telegram.requestsOf('messages.sendMedia').length).toBe(1);

  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', {name: 'Attach'}).click();
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: /Photo or Video/i}).click();
  await (await chooser).setFiles([
    {name: 'photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(image)},
    {name: 'clip.mp4', mimeType: 'video/mp4', buffer: Buffer.from(makeMp4())}
  ]);
  await expect(popup.locator('.popup-item-album .album-item')).toHaveCount(2);
  const album = await send('Weekend album');
  await expect(album.locator('.album-item')).toHaveCount(2);
  await expect.poll(() => telegram.requestsOf('messages.sendMultiMedia').length).toBe(1);
  const {multi_media} = telegram.requestsOf('messages.sendMultiMedia')[0].params;
  expect(multi_media.map(({media}) => media._)).toEqual(['inputMediaPhoto', 'inputMediaDocument']);
  expect(multi_media[0].message).toBe('Weekend album');
  await expect(album).toHaveClass(/is-(sent|read)/);

  const drop = async(name) => {
    await row.drop({files: {name, mimeType: 'text/plain', buffer: Buffer.from(name)}});
    await expect(popup).toContainText(name);
    await expect(chat.locator('.drops-container.is-visible')).toHaveCount(0);
  };
  await drop('notes.txt');
  const notes = await send('Meeting notes');
  await expect(notes).toHaveClass(/is-(sent|read)/);
  await expect.poll(() => telegram.requestsOf('messages.sendMedia').length).toBe(2);
  await drop('draft.txt');
  const uploads = telegram.hold('upload.saveFilePart');
  const draft = await send('Unfinished draft');
  await expect.poll(() => uploads.requests.length).toBeGreaterThan(0);
  await expect(draft.locator('.preloader-container')).toBeVisible();
  const other = await page.context().newPage();
  other.on('pageerror', (error) => telegram.fail(error));
  await other.goto(url);
  await other.locator('#page-chats .chatlist-chat', {hasText: 'Bob'}).click();
  const pending = other.locator('.chat.active .bubble.is-out', {hasText: 'Unfinished draft'});
  await pending.locator('.preloader-container').click();
  await expect(pending).toHaveCount(0);
  await expect(draft).toHaveCount(0);
  await expect(chat.getByRole('button', {name: 'Clear failed message'})).toHaveCount(0);
  uploads.release();
  expect(telegram.requestsOf('messages.sendMedia')).toHaveLength(2);
});
