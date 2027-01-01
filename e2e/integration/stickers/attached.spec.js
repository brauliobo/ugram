import {expect, test} from '../telegram';

test.use({actionTimeout: 15000});

test('opens a pack attached to a photo from the media viewer', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const pack = world.stickers.addSet({title: 'Garden', installed: false});
  const {message} = world.files.media.sendPhoto(bob, alice, {caption: 'Sunflowers', width: 640, height: 480});
  message.media.photo.pFlags.has_stickers = true;
  world.stickers.attachSetToMedia(message.media.photo, pack);
  await boot([alice]);
  await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();
  const bubble = page.locator('.bubble', {hasText: 'Sunflowers'});
  const photo = bubble.locator('img.media-photo:not(.thumbnail)');
  await expect(photo).toBeVisible();
  await expect(bubble.locator('.preloader-container')).toHaveCount(0);
  await expect.poll(() => photo.evaluate((image) => image.complete && image.naturalWidth > 0)).toBe(true);
  await photo.click();
  const viewer = page.locator('.media-viewer-whole.active');
  await expect(viewer).toBeVisible();
  await expect(viewer.locator('.media-viewer-caption')).toContainText('Sunflowers');
  const image = viewer.locator('.media-viewer-movers img').last();
  await expect(image).toBeVisible();
  await image.click({button: 'right'});
  const action = page.locator('.btn-menu.contextmenu.active').getByRole('menuitem', {name: 'View Sticker Set'});
  await expect(action).toBeVisible();
  await action.click();
  await expect(page.getByTestId('stickers-popup')).toContainText('Garden');
  expect(String(telegram.requestsOf('messages.getAttachedStickers')[0].params.media.id.id)).toBe(message.media.photo.id);
});
