import {expect, test} from '../telegram';

const peerUser = (user) => ({_: 'peerUser', user_id: user.id});

async function dragBetween(page, fromLocator, toLocator, steps = 8) {
  const from = await fromLocator.boundingBox();
  const to = await toLocator.boundingBox();
  expect(from).not.toBeNull();
  expect(to).not.toBeNull();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 2, from.y + from.height / 2);
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {steps});
  await page.mouse.up();
}

test('drags to select messages and albums, copies, and bulk-deletes with server checks', async({page, telegram, boot}) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);

  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100002'});
  const news = telegram.world.addChannel({title: 'News Channel', creator: alice});

  const bobFirst = telegram.world.send(bob.id, peerUser(alice), {text: 'First selectable text'}).message;
  telegram.world.files.media.sendAlbum(bob.id, peerUser(alice), [
    {caption: 'Album caption note'},
    {},
    {}
  ]);
  telegram.world.send(bob.id, peerUser(alice), {text: 'After album text'});
  telegram.world.send(alice.id, peerUser(bob), {text: 'Own message stays'});

  telegram.world.send(alice.id, news.peer, {text: 'Channel post alpha'});
  telegram.world.send(alice.id, news.peer, {text: 'Channel post beta'});

  await boot([alice]);

  await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();
  const firstBubble = page.locator('.chat.active .bubble', {hasText: 'First selectable text'});
  const afterBubble = page.locator('.chat.active .bubble', {hasText: 'After album text'});
  const albumBubble = page.locator('.chat.active .bubble.is-album.is-grouped');
  const albumItems = albumBubble.locator('.grouped-item');
  const selectionBar = page.locator('.chat.active .selection-container');
  const selectionCount = selectionBar.locator('.selection-container-count');

  await expect(firstBubble).toBeVisible();
  await expect(albumItems).toHaveCount(3);
  await expect(afterBubble).toBeVisible();

  // 1. Partial text drag inside one message stays a native text selection without entering bulk selection.
  const firstTextBox = await firstBubble.locator('.translatable-message').boundingBox();
  expect(firstTextBox).not.toBeNull();
  await page.mouse.move(firstTextBox.x + 2, firstTextBox.y + firstTextBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(firstTextBox.x + Math.min(36, firstTextBox.width / 3), firstTextBox.y + firstTextBox.height / 2, {steps: 5});
  await page.mouse.up();
  await expect(selectionBar).toHaveCount(0);
  const partialSelection = await page.evaluate(() => window.getSelection().toString());
  expect(partialSelection.length).toBeGreaterThan(0);

  // 2. Dragging across messages enters multi-select mode and expands the full album as one unit.
  await dragBetween(page, firstBubble.locator('.translatable-message'), afterBubble.locator('.translatable-message'));
  await expect(selectionBar).toBeVisible();
  await expect(selectionCount).toContainText('5 messages');
  await expect(selectionBar.locator('.selection-container-delete')).toBeEnabled();
  await expect(selectionBar.locator('.selection-container-forward')).toBeEnabled();
  await expect(albumItems.nth(0)).toHaveClass(/is-selected/);
  await expect(albumItems.nth(1)).toHaveClass(/is-selected/);
  await expect(albumItems.nth(2)).toHaveClass(/is-selected/);
  await expect.poll(() => page.evaluate(() => window.getSelection().toString())).toBe('');

  // Individual album item checkbox toggles just that item without deselecting its siblings.
  await albumItems.nth(1).locator('label.checkbox-field').click();
  await expect(selectionCount).toContainText('4 messages');
  await expect(albumItems.nth(1)).not.toHaveClass(/is-selected/);
  await expect(albumItems.nth(0)).toHaveClass(/is-selected/);
  await albumItems.nth(1).locator('label.checkbox-field').click();
  await expect(selectionCount).toContainText('5 messages');

  // 3. Copy selected text + caption from the bulk bar.
  await selectionBar.locator('.selection-container-copy').click();
  await expect(selectionBar).toHaveCount(0);
  await expect(page.locator('.toast')).toContainText(/copied/i);
  const clipboardText = await page.evaluate(() => navigator.clipboard.readText());
  expect(clipboardText).toContain('First selectable text');
  expect(clipboardText).toContain('Album caption note');
  expect(clipboardText).toContain('After album text');
  await expect(page.locator('.toast')).toHaveCount(0);

  // 4. Dragging inside only the album container edge without crossing out does not select anything.
  const albumBox = await albumBubble.boundingBox();
  const lastItemBox = await albumItems.nth(2).boundingBox();
  expect(albumBox).not.toBeNull();
  expect(lastItemBox).not.toBeNull();
  await page.mouse.move(albumBox.x + 2, albumBox.y + 4);
  await page.mouse.down();
  await page.mouse.move(lastItemBox.x + lastItemBox.width / 2, lastItemBox.y + lastItemBox.height / 2, {steps: 6});
  await page.mouse.up();
  await expect(selectionBar).toHaveCount(0);

  // 5. Drag from a text bubble straight into the nearest album item (expands whole album), then drag back across it to deselect.
  await dragBetween(page, afterBubble.locator('.translatable-message'), albumItems.nth(2), 1);
  await expect(selectionBar).toBeVisible();
  await expect(selectionCount).toContainText('4 messages', {timeout: 5000});

  // Dragging across the same range again deselects the whole unit back to 0.
  await dragBetween(page, afterBubble.locator('.translatable-message'), albumItems.nth(2), 1);
  await expect(selectionBar).toHaveCount(0);
  expect(await page.evaluate(() => document.body.classList.contains('no-select'))).toBe(false);

  // 6. Bulk delete failure (MESSAGE_DELETE_FORBIDDEN) leaves messages intact.
  await dragBetween(page, afterBubble.locator('.translatable-message'), albumItems.nth(0));
  await expect(selectionCount).toContainText('4 messages');

  telegram.failNext('messages.deleteMessages', 'MESSAGE_DELETE_FORBIDDEN');
  await selectionBar.locator('.selection-container-delete').click();
  const deletePopup = page.locator('.popup-delete-chat');
  await expect(deletePopup).toBeVisible({timeout: 8000});
  await deletePopup.locator('button', {hasText: 'Delete'}).click();

  await expect.poll(() => telegram.requestsOf('messages.deleteMessages').some((r) => r.error?.type === 'MESSAGE_DELETE_FORBIDDEN'), {timeout: 8000}).toBe(true);
  await expect(deletePopup).toHaveCount(0, {timeout: 8000});
  await expect(selectionBar).toHaveCount(0, {timeout: 8000});
  await expect(albumBubble).toBeVisible({timeout: 8000});
  await expect(afterBubble).toBeVisible({timeout: 8000});

  // 7. Confirming bulk delete removes the album and following message on UI and server.
  await dragBetween(page, afterBubble.locator('.translatable-message'), albumItems.nth(0));
  await expect(selectionCount).toContainText('4 messages', {timeout: 8000});
  await selectionBar.locator('.selection-container-delete').click();
  await expect(deletePopup).toBeVisible({timeout: 8000});
  const revokeBox = deletePopup.locator('input[type="checkbox"]');
  if(!(await revokeBox.isChecked())) {
    await deletePopup.locator('label.checkbox-field').click();
  }
  await deletePopup.locator('button', {hasText: 'Delete'}).click();

  await expect(page.locator('.chat.active .bubble.is-ugram-deleted')).toHaveCount(2, {timeout: 8000});
  await expect(page.locator('.chat.active').getByRole('group', {name: 'Show message'})).toContainText('2 deleted messages', {timeout: 8000});
  const okDeletes = telegram.requestsOf('messages.deleteMessages').filter((r) => !r.error);
  expect(okDeletes).toHaveLength(1);
  expect(okDeletes[0].params.id).toHaveLength(4);
  expect(okDeletes[0].params.pFlags?.revoke).toBe(true);
  expect(telegram.world.history(alice.id, peerUser(bob)).map((m) => m.message)).toEqual([
    'Own message stays',
    'First selectable text'
  ]);

  // 8. Another device deleting a message pushes updateDeleteMessages to the open chat.
  telegram.device(bob).delete([bobFirst.id], true);
  await expect(page.locator('.chat.active .bubble.is-ugram-deleted')).toHaveCount(3, {timeout: 8000});
  await expect(page.locator('.chat.active').getByRole('group', {name: 'Show message'})).toContainText('3 deleted messages', {timeout: 8000});

  // 9. Bulk-deleting channel posts calls channels.deleteMessages and marks them deleted cleanly.
  await page.locator('.chatlist-chat', {hasText: 'News Channel'}).click();
  const postAlpha = page.locator('.chat.active .bubble', {hasText: 'Channel post alpha'});
  const postBeta = page.locator('.chat.active .bubble', {hasText: 'Channel post beta'});
  await expect(postAlpha).toBeVisible({timeout: 8000});
  await expect(postBeta).toBeVisible({timeout: 8000});

  await dragBetween(page, postAlpha.locator('.translatable-message'), postBeta.locator('.translatable-message'));
  await expect(selectionCount).toContainText('2 messages', {timeout: 8000});
  await selectionBar.locator('.selection-container-delete').click();
  await expect(page.locator('.popup-delete-chat')).toBeVisible({timeout: 8000});
  await page.locator('.popup-delete-chat button', {hasText: 'Delete'}).click();

  await expect(page.locator('.chat.active .bubble.is-ugram-deleted')).toHaveCount(2, {timeout: 8000});
  expect(telegram.requestsOf('channels.deleteMessages')).toHaveLength(1);
  expect(telegram.requestsOf('channels.deleteMessages')[0].params.id).toHaveLength(2);
});
