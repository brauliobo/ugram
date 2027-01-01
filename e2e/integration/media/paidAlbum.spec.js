import {expect, test} from '../telegram';
import {makeJpeg, sniffImageDimensions} from '../../../src/tests/telegramApi/world/mediaBytes';

test('retries a refused paid album as a single priced channel post', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const channel = world.addChannel({title: 'Gallery', creator: alice});
  channel.paidMediaAllowed = true;
  world.send(alice.id, channel.peer, {text: 'New releases'});
  await boot([alice]);
  await page.locator('.chatlist-chat', {hasText: 'Gallery'}).click();
  const chat = page.locator('.chat.active');
  const popup = page.locator('.popup-new-media');
  const files = [320, 480].map((width) => ({
    name: width + '.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(makeJpeg({width, height: 240}))
  }));
  const post = async() => {
    const uploads = telegram.hold('messages.uploadMedia');
    const chooser = page.waitForEvent('filechooser');
    await chat.getByRole('button', {name: 'Attach'}).click();
    await page.locator('.btn-menu.active .btn-menu-item', {hasText: /Photo or Video/i}).click();
    await (await chooser).setFiles(files);
    await expect(popup.locator('.album-item')).toHaveCount(2);
    await popup.locator('.popup-header .btn-menu-toggle').click();
    await page.getByRole('menuitem', {name: 'Make this content paid'}).click();
    await page.getByTestId('make-paid-input').fill('37');
    await page.getByTestId('make-paid-confirm').click();
    await popup.locator('.input-message-input[contenteditable="true"]:not(.input-field-input-fake)').fill('Prints');
    await popup.locator('.simple-message-input-confirm').click();
    await expect(popup).toHaveCount(0);
    await expect.poll(() => uploads.requests.length).toBe(2);
    const second = uploads.requests.find(({params}) => {
      const part = telegram.requestsOf('upload.saveFilePart').find(({params: {file_id, file_part}}) =>
        file_id === params.media.file.id && file_part === 0);
      return sniffImageDimensions(part.params.bytes).w === 480;
    });
    return {uploads, second};
  };
  const album = chat.locator('.bubble', {hasText: 'Prints'});
  const failed = await post();
  await expect(chat.locator('.bubble.photo')).toHaveCount(1);
  await expect(album.locator('.album-item')).toHaveCount(2);
  telegram.failNext('messages.uploadMedia', 'IMAGE_PROCESS_FAILED');
  failed.second.respond();
  await expect(album).toHaveClass(/is-error/);
  failed.uploads.release();
  expect(telegram.requestsOf('messages.sendMedia')).toHaveLength(0);
  await album.getByRole('button', {name: 'Clear failed message'}).click();
  await expect(album).toHaveCount(0);
  const retry = await post();
  retry.second.respond();
  retry.uploads.release();
  await expect.poll(() => telegram.requestsOf('messages.sendMedia').length).toBe(1);
  const {params} = telegram.requestsOf('messages.sendMedia')[0];
  expect(params).toMatchObject({
    peer: {channel_id: channel.id},
    message: 'Prints',
    media: {
      _: 'inputMediaPaidMedia',
      stars_amount: 37,
      extended_media: [{_: 'inputMediaPhoto'}, {_: 'inputMediaPhoto'}]
    }
  });
  const widths = params.media.extended_media.map(({id}) => world.files.media.photos.get(String(id.id)).meta.sizes.at(-1).w);
  expect(widths).toEqual([320, 480]);
  expect(telegram.requestsOf('messages.sendMultiMedia')).toHaveLength(0);
  await expect(album.locator('.album-item')).toHaveCount(2);
  await expect(chat.locator('.bubble.photo')).toHaveCount(1);
  expect(telegram.requestsOf('messages.sendMedia')).toHaveLength(1);
});
