import {expect, test} from '../telegram';
import {makeMp4, makePng} from '../../../src/tests/telegramApi/world/mediaBytes';

async function openPreviews({page, telegram, boot}, editable) {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bot = world.addUser({firstName: 'ShopBot', username: 'shop_bot', bot: true, botHasMainApp: true});
  bot.botCanEdit = editable;
  bot.ownerId = editable ? alice.id : undefined;
  bot.botInfo = {pFlags: {has_preview_medias: true}};
  const photo = world.files.media.photo({width: 160, height: 120, bytes: makePng({width: 160, height: 120})});
  const preview = {_: 'botPreviewMedia', date: world.now, media: {_: 'messageMediaPhoto', pFlags: {}, photo}};
  bot.previews = new Map([['', [preview]], ['fr', [preview]]]);
  world.send(bot.id, {_: 'peerUser', user_id: alice.id}, {text: 'Welcome'});
  await boot([alice]);
  await page.locator('.chatlist-chat').filter({hasText: 'ShopBot'}).click();
  await page.locator('.chat.active .chat-info-button').click();
  await page.getByTestId('peer-profile-modal').getByText('App previews').click();
  const popup = page.getByTestId('bot-previews');
  await expect(popup.locator('img')).toHaveCount(1);
  await expect.poll(() => popup.locator('img').evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  return {popup, bot, photo};
}

test.use({viewport: {width: 390, height: 844}});

test('views previews in a mini app profile without editing rights', async({page, telegram, boot}) => {
  const {popup, bot} = await openPreviews({page, telegram, boot}, false);
  expect(telegram.requestsOf('bots.getPreviewMedias')[0].params.bot.user_id).toBe(bot.id);
  await expect(popup.getByText('Add photo or video')).toHaveCount(0);
  expect(telegram.requestsOf('bots.getPreviewInfo')).toHaveLength(0);
  await popup.getByRole('button', {name: 'Close'}).click();
  await expect(popup).toHaveCount(0);
});

test('publishes, moves, replaces and removes a localized app preview', async({page, telegram, boot}) => {
  const {popup, photo} = await openPreviews({page, telegram, boot}, true);
  await popup.getByText('All languages', {exact: true}).click();
  await page.getByText('Français', {exact: true}).click();
  await expect(popup.locator('img')).toHaveCount(1);
  const upload = async(label, file) => {
    const chosen = page.waitForEvent('filechooser');
    await popup.getByText(label, {exact: true}).first().click();
    await (await chosen).setFiles(file);
  };
  await upload('Add photo or video', {name: 'preview.png', mimeType: 'image/png', buffer: Buffer.from(makePng())});
  await expect(popup.locator('img')).toHaveCount(2);
  expect(telegram.requestsOf('bots.addPreviewMedia')[0].params.lang_code).toBe('fr');
  await popup.getByLabel('Move down').first().click();
  await expect.poll(() => telegram.requestsOf('bots.reorderPreviewMedias').length).toBe(1);
  expect(String(telegram.requestsOf('bots.reorderPreviewMedias')[0].params.order[1].id.id)).toBe(String(photo.id));
  await upload('Replace', {name: 'preview.mp4', mimeType: 'video/mp4', buffer: Buffer.from(makeMp4())});
  await expect(popup.locator('video')).toBeVisible();
  await expect.poll(() => popup.locator('video').evaluate(video => video.videoWidth)).toBe(64);
  await expect.poll(() => telegram.requestsOf('bots.editPreviewMedia').length).toBe(1);
  await popup.getByLabel('Delete', {exact: true}).first().click();
  await page.locator('.popup-confirmation.active').getByText('Delete', {exact: true}).click();
  await expect(popup.locator('img')).toHaveCount(1);
  await expect(popup.locator('video')).toHaveCount(0);
  expect(telegram.requestsOf('bots.deletePreviewMedia')[0].params.lang_code).toBe('fr');
  await popup.getByText('Remove translation').click();
  await page.locator('.popup-confirmation.active').getByText('Delete', {exact: true}).click();
  await expect(popup.getByText('All languages', {exact: true})).toBeVisible();
  await expect(popup.locator('img')).toHaveCount(1);
  expect(telegram.requestsOf('bots.getPreviewInfo').at(-1).params.lang_code).toBe('');
});
