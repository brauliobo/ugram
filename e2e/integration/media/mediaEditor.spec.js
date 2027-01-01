import {expect, test} from '../telegram';
import {makeJpeg} from '../../../src/tests/telegramApi/world/mediaBytes';

test('V06: edit a photo before sending (crop, rotate, flip, adjust, draw, text, sticker, undo/redo, cancel confirm, export)', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});

  world.stickers.addSet({
    title: 'Editor Stickers',
    shortName: 'editor_pack',
    stickers: [{alt: '😀', keywords: ['smile']}, {alt: '🚀', keywords: ['rocket']}]
  });
  world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Send me an edited pic'});

  await boot([alice]);

  await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();
  await expect(page.locator('.bubble', {hasText: 'Send me an edited pic'})).toBeVisible();

  // Open Attach -> Photo or Video -> select valid JPEG file.
  const fileChooserPromise = page.waitForEvent('filechooser');
  await page.getByRole('button', {name: 'Attach'}).click();
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: /Photo or Video/i}).click();
  const fileChooser = await fileChooserPromise;
  const {width, height} = page.viewportSize();
  await page.mouse.move(width / 2, height / 2);
  await fileChooser.setFiles({
    name: 'source.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from(makeJpeg({width: 320, height: 240}))
  });

  const newMediaPopup = page.locator('.popup-new-media');
  await expect(newMediaPopup).toBeVisible();
  const mediaItem = newMediaPopup.locator('.popup-item-media').first();
  await expect(mediaItem).toBeVisible();

  await expect(newMediaPopup.locator('.popup-item-media:hover')).toBeVisible();
  const actionMenu = page.locator('.popup-item-media-action-menu');
  await expect(actionMenu).toBeVisible();
  await actionMenu.locator('.popup-item-media-action').first().click();

  const editor = page.locator('.media-editor__overlay');
  await expect(editor).toBeVisible();

  // 1. Adjustments (default active tab) + Undo / Redo.
  const brightness = editor.getByLabel('Brightness');
  await expect(brightness).toBeVisible();
  await brightness.fill('20');
  await brightness.dispatchEvent('change');
  const undoBtn = editor.getByRole('button', {name: 'Undo'});
  const redoBtn = editor.getByRole('button', {name: 'Redo'});
  await expect(undoBtn).toBeEnabled();
  await undoBtn.click();
  await expect(redoBtn).toBeEnabled();
  await redoBtn.click();

  // 2. Crop, rotate, flip.
  await editor.getByRole('tab', {name: 'Crop'}).click();
  await editor.getByRole('button', {name: '1:1'}).click();
  await editor.locator('#media-editor-panel-crop').getByRole('button', {name: 'Rotate'}).click();
  await editor.locator('#media-editor-panel-crop').getByRole('button', {name: 'Flip'}).click();

  // 3. Draw with brush on canvas.
  await editor.getByRole('tab', {name: 'Tool'}).click();
  const surface = editor.locator('.media-editor__canvas-surface');
  const box = await surface.boundingBox();
  expect(box).toBeTruthy();
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx - 40, cy - 20);
  await page.mouse.down();
  await page.mouse.move(cx + 40, cy + 20, {steps: 5});
  await page.mouse.up();

  // 4. Add text layer and type text.
  await editor.getByRole('tab', {name: 'Text'}).click();
  await editor.locator('#media-editor-panel-text').getByRole('button', {name: 'Add'}).click();
  const textEditable = editor.locator('.media-editor__text-layer-layout[contenteditable="true"]').first();
  await expect(textEditable).toBeVisible();
  await textEditable.click();
  await page.keyboard.type('Hello');
  await expect(textEditable).toContainText('Hello');

  // 5. Add sticker layer from sticker catalog.
  await editor.getByRole('tab', {name: 'Stickers'}).click();
  const stickerBtn = editor.locator('.media-editor__stickers-grid .media-editor__stickers-grid-item').first();
  await expect(stickerBtn).toBeVisible();
  await stickerBtn.click();
  await expect(editor.locator('.media-editor__sticker-layer-content')).toHaveCount(1);

  // 6. Cancel shows discard confirmation; dismiss popup to stay in editor.
  await editor.locator('.media-editor__topbar-cancel').click();
  const confirmPopup = page.locator('.popup-confirmation');
  await expect(confirmPopup).toBeVisible();
  await expect(confirmPopup).toContainText(/Discard Changes/i);
  await confirmPopup.locator('.popup-button', {hasText: /Cancel/i}).click();
  await expect(confirmPopup).toHaveCount(0);
  await expect(editor).toBeVisible();

  // 7. Export edited image and send message in chat.
  await editor.getByRole('button', {name: 'Done'}).click();
  await expect(editor).toHaveCount(0);
  await expect(newMediaPopup).toBeVisible();

  await newMediaPopup.locator('.input-message-input[contenteditable="true"]:not(.input-field-input-fake)').fill('Edited photo');
  await newMediaPopup.locator('.simple-message-input-confirm').click();
  await expect(newMediaPopup).toHaveCount(0);

  const sentBubble = page.locator('.chat.active .bubble.is-out', {hasText: 'Edited photo'});
  await expect(sentBubble).toBeVisible();
  await expect(sentBubble.locator('img.media-photo')).toBeVisible();
  expect(telegram.requestsOf('upload.saveFilePart').length).toBeGreaterThan(0);
  expect(telegram.requestsOf('messages.sendMedia')).toHaveLength(1);
});
