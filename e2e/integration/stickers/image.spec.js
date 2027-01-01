import {expect, test} from '../telegram';
import {makeJpeg} from '../../../src/tests/telegramApi/world/mediaBytes';

test.use({actionTimeout: 15000});

test('creates an image sticker with the media editor, picks a mask and sets a cover', async({page, telegram, boot}, info) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  world.stickers.addSet({title: 'Glasses', masks: true});
  world.stickers.addSet({title: 'Garden', installed: false});
  await page.setViewportSize({width: 390, height: 844});
  await boot([alice]);

  async function capture(name) {
    await page.screenshot({path: info.outputPath(name + '.png')});
    await page.emulateMedia({colorScheme: 'dark'});
    await expect(page.locator('html')).toHaveClass(/night/);
    await page.evaluate(() => document.activeViewTransition?.finished);
    await page.screenshot({animations: 'disabled', path: info.outputPath(name + '-dark.png')});
    await page.emulateMedia({colorScheme: 'light'});
    await expect(page.locator('html')).not.toHaveClass(/night/);
    await page.evaluate(() => document.activeViewTransition?.finished);
  }

  await page.locator('#column-left .sidebar-tools-button').click();
  await page.locator('.btn-menu.active').getByRole('menuitem', {name: /Settings/}).click();
  await page.getByTestId('settings-row-stickers').click();
  await expect(page.getByTestId('stickers-emoji-settings')).toBeVisible();
  await expect(page.getByTestId('packs-trending')).toBeVisible();
  await page.getByTestId('packs-trending').click();
  await expect(page.locator('.stickers-set-row', {hasText: 'Garden'})).toBeVisible();
  await page.getByTestId('packs-trending').evaluate(el => el.scrollIntoView({block: 'start'}));
  await capture('catalog');
  await page.getByTestId('create-pack').click();
  const popup = page.getByTestId('sticker-editor');
  await popup.getByTestId('pack-title').fill('Summer garden');
  await popup.getByTestId('suggest-name').click();
  await expect(popup).toContainText('This name is available');
  await capture('create');

  async function editImage(button, mask) {
    const chooser = page.waitForEvent('filechooser');
    await popup.getByTestId(button).click();
    await (await chooser).setFiles({
      name: 'garden.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.from(makeJpeg({width: 320, height: 240}))
    });
    const editor = page.locator('.media-editor__overlay');
    await expect(editor).toBeVisible();
    if(mask) {
      await editor.getByRole('tab', {name: 'Stickers'}).click();
      await expect(editor.getByRole('button', {name: 'Glasses'})).toBeVisible();
      await editor.getByRole('button', {name: 'Glasses'}).click();
      await editor.locator('.media-editor__stickers-grid-item').first().click();
      await expect(editor.locator('.media-editor__sticker-layer-content')).toHaveCount(1);
      expect(telegram.requestsOf('messages.getMaskStickers')).toHaveLength(1);
      await capture('masks');
    }
    await editor.getByRole('button', {name: 'Done'}).click();
    await expect(editor).toHaveCount(0);
  }

  await editImage('sticker-image', true);
  await expect(popup.getByTestId('sticker-emoji')).toBeVisible();
  await popup.getByTestId('sticker-emoji').fill('🌻');
  await expect(popup.getByTestId('save-sticker')).toBeEnabled();
  await popup.getByTestId('save-sticker').click();
  await expect(popup.getByTestId('pack-cover')).toBeVisible();
  expect(telegram.requestsOf('messages.getDocumentByHash')[0].params.sha256).toHaveLength(32);
  expect(telegram.requestsOf('stickers.createStickerSet')[0].params.stickers[0].emoji).toBe('🌻');
  await expect(popup.locator('.tile .sticker-media')).toHaveAttribute('data-media-state', 'ready');
  await capture('pack');
  await editImage('pack-cover', false);
  await expect(popup.getByRole('status')).toContainText('Pack cover updated');
  expect(telegram.requestsOf('stickers.setStickerSetThumb')[0].params.thumb.id).toBeTruthy();
  await popup.locator('[data-testid^="edit-sticker-"]').click();
  await expect(popup.getByTestId('sticker-emoji')).toHaveValue('🌻');
  await expect(popup.locator('.chosen .sticker-media')).toHaveAttribute('data-media-state', 'ready');
  await capture('item');
});
