import {buffer} from 'node:stream/consumers';
import {unzipSync} from 'fflate';
import {expect, test} from '../telegram';

test('keeps local edits and deletions across reload and exports only current chat messages', async({page, telegram, boot}) => {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100002'});
  const carol = telegram.world.addUser({firstName: 'Carol', phone: '15550100003'});
  telegram.world.addContact(alice, carol);
  alice.savedContacts = [{
    _: 'savedPhoneContact', first_name: 'Dave', last_name: '', phone: '15550100004', date: telegram.world.now
  }];
  telegram.device(carol).send(alice, 'Other conversation');
  const group = telegram.world.addGroup({title: 'Book club', creator: alice, members: [bob]});
  const former = telegram.world.addSupergroup({title: 'Former club', creator: bob, members: [alice]});
  telegram.device(alice).send(former, 'My old note');
  telegram.device(bob).send(former, 'Another member');
  former.members.delete(alice.id);
  const phone = telegram.device(bob);
  phone.send(group, 'Club meeting');
  const notes = Array.from({length: 104}, (_, i) => 'Note ' + (i + 1));
  for(const text of notes) phone.send(alice, text);
  const old = phone.send(alice, 'Before editing');
  const removed = phone.send(alice, 'Withdrawn text');
  const bytes = new Uint8Array([1, 2, 3]);
  const document = telegram.world.files.document({
    mimeType: 'application/pdf',
    bytes,
    attributes: [{_: 'documentAttributeFilename', file_name: 'note.pdf'}]
  });
  phone.send(alice, 'Last note', {media: {_: 'messageMediaDocument', pFlags: {}, document}});
  const url = new URL(await boot([carol, alice]));
  await expect(page.locator('.chatlist-chat', {hasText: 'Alice'})).toBeVisible();
  url.searchParams.set('account', '2');
  await page.goto(url.href);
  const chat = page.locator('.chat.active');
  const history = (id) => page.getByTestId('chat-history-' + id);
  const openHistory = async() => {
    await chat.locator('.chat-utils .btn-menu-toggle:not(.hide)').click();
    await page.locator('.btn-menu.active .submenu-trigger', {hasText: 'History'}).hover();
    await page.locator('.btn-menu-item', {hasText: 'Manage History…'}).click();
    await expect(history('modal')).toBeVisible();
  };
  await page.locator(`.chatlist-chat[data-peer-id="${bob.id}"]`, {hasText: 'Bob'}).click();
  await expect(chat.getByText('Last note', {exact: true})).toBeVisible();
  const currentEntry = () => page.evaluate(() => navigation.currentEntry.key);
  const chatEntry = await currentEntry();
  await openHistory();
  const download = telegram.hold('messages.getHistory');
  await history('download-row').click();
  await expect(history('download-banner')).toBeVisible();
  await expect(page.locator('.toast')).toHaveCount(0);
  await history('stop-banner').click();
  await expect(history('download-banner')).toBeHidden();
  download.release();
  await expect(page.locator('.toast')).toHaveCount(0);
  await history('download-row').click();
  await expect(history('stat-saved')).toContainText('107');
  await expect(page.locator('.toast')).toHaveCount(0);
  await history('modal-close').click();

  phone.edit(alice, old.id, 'Revised note');
  const edited = chat.locator('.bubble.has-ugram-edit', {hasText: 'Revised note'});
  const deleted = chat.locator('.bubble.is-ugram-deleted');
  await expect(edited).toBeVisible();
  phone.delete([removed.id]);
  await expect(deleted).toBeVisible();
  await openHistory();
  await expect(history('stat-deleted')).toContainText('1');
  await expect(history('stat-edited')).toContainText('1');
  await history('export-row').click();
  const start = page.getByTestId('export-data-start');
  telegram.failNext('account.initTakeoutSession', 'TAKEOUT_INIT_DELAY_3600');
  await start.click();
  await expect(page.getByTestId('export-data-error')).toContainText('Try again in 60 minutes');
  const pending = telegram.hold('messages.getHistory', (_, request) => !!request.takeoutId);
  await start.click();
  await expect(page.getByTestId('export-data-progress')).toContainText('Exporting messages');
  await pending.next();
  await page.getByTestId('export-data-cancel').click();
  const aborted = await telegram.request('account.finishTakeoutSession');
  expect(aborted.takeoutId).toBeDefined();
  expect(aborted.params.pFlags?.success).toBeFalsy();
  pending.release();

  const exportFile = async() => {
    const file = page.waitForEvent('download', {timeout: 15000});
    await start.click();
    const download = await file;
    return buffer(await download.createReadStream());
  };
  const payload = JSON.parse(await exportFile());
  const finished = await telegram.request('account.finishTakeoutSession', (params) => params.pFlags?.success);
  expect(finished.takeoutId).not.toBe(aborted.takeoutId);
  expect(telegram.requestsOf('messages.getSplitRanges')[0].takeoutId).toBe(aborted.takeoutId);
  expect(payload.chats).toHaveLength(1);
  expect(payload.chats[0].messages.map(({text}) => text)).toEqual([...notes, 'Revised note', 'Last note']);
  const popup = page.getByTestId('export-data-popup');
  await popup.getByText('Download binary media files (ZIP archive)', {exact: true}).click();
  await popup.getByText('Other files', {exact: true}).click();
  const archive = unzipSync(await exportFile());
  const saved = JSON.parse(new TextDecoder().decode(archive['result.json']));
  const attachment = saved.chats[0].messages.at(-1);
  expect(attachment.file).toMatch(/^files\/.*note\.pdf$/);
  expect(archive[attachment.file]).toEqual(bytes);

  await popup.getByText('Download binary media files (ZIP archive)', {exact: true}).click();
  await page.getByTestId('export-scope-account').click();
  await popup.getByText('Personal chats', {exact: true}).click();
  const before = telegram.requests.length;
  const contacts = JSON.parse(await exportFile());
  expect(contacts.contacts.list.map((contact) => contact.first_name)).toEqual(['Carol', 'Dave']);
  expect((await telegram.request('contacts.getSaved')).takeoutId).toBeDefined();
  expect(contacts.chats.map((chat) => chat.title)).toEqual(['Book club', 'Former club']);
  expect(contacts.chats[1].messages.map(({text}) => text)).toEqual(['My old note']);
  expect((await telegram.request('messages.getChats')).params.id).toEqual([group.id]);
  expect((await telegram.request('channels.getLeftChannels')).takeoutId).toBeDefined();
  const requested = telegram.requests.slice(before).filter((call) => call.method === 'messages.getHistory' && call.takeoutId);
  expect(requested.map(({params}) => params.peer.chat_id)).toEqual([group.id]);
  await popup.getByText('Contacts list', {exact: true}).click();
  await page.getByTestId('export-format-html').click();
  const html = (await exportFile()).toString();
  expect(html).toContain('Club meeting');
  expect(html).not.toContain('Carol');
  expect(html).not.toContain('Revised note');
  await page.getByTestId('export-data-close').click();
  await expect(popup).toHaveCount(0);
  await history('modal-close').click();
  await expect(history('modal')).toHaveCount(0);
  await expect.poll(currentEntry).toBe(chatEntry);
  await page.reload({waitUntil: 'domcontentloaded'});
  await expect(edited).toBeVisible();
  await expect(deleted).toBeVisible();
  await expect(chat.locator('.bubble.has-ugram-edit, .bubble.is-ugram-deleted')).toHaveText([/Revised note/, /Withdrawn text/]);

  await openHistory();
  await expect(history('stat-deleted')).toContainText('1');
  await expect(history('stat-edited')).toContainText('1');
  await history('remove-deleted-row').click();
  await page.locator('.popup-peer.active').getByRole('button', {name: 'Cancel'}).click();
  await expect(history('stat-deleted')).toContainText('1');
  await history('remove-deleted-row').click();
  await page.locator('.popup-peer.active').getByRole('button', {name: 'Delete Permanently'}).click();
  await expect(history('stat-deleted')).toContainText('0');
  await expect(deleted).toHaveCount(0);
  await expect(page.locator('.toast')).toHaveCount(0);
});
