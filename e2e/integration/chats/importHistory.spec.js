import {zipSync} from 'fflate';
import {expect, test} from '../telegram';
import {openSettingsSubtab} from '../settings/helpers';

test('checks a transcript and destination before importing chat history with media', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  world.addContact(alice, bob);
  world.addContact(bob, alice);
  telegram.device(bob).send(alice, 'Hello');
  await boot([alice]);
  await openSettingsSubtab(page, 'settings-row-data', 'data-storage-settings');
  await page.getByTestId('import-history').click();
  const input = page.getByTestId('history-file');
  await input.setInputFiles({name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('Not a chat')});
  await expect(page.getByTestId('import-error')).toBeVisible();
  const text = '[01/01/2020, 12:00] Bob: Meeting notes\n[01/01/2020, 12:01] Alice: notes.pdf';
  const archive = zipSync({'chat.txt': Buffer.from(text), 'media/list.pdf': Buffer.from('List')});
  await input.setInputFiles({name: 'chat.zip', mimeType: 'application/zip', buffer: Buffer.from(archive)});
  const select = page.getByTestId('import-select');
  await expect(select).toBeEnabled();
  await page.getByTestId('history-media').setInputFiles({
    name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('Notes')
  });
  await select.click();
  await page.getByTestId('pick-user-popup').getByText('Bob', {exact: true}).first().click();
  await expect(page.getByText('Both participants will see these messages.')).toBeVisible();
  expect(telegram.requestsOf('messages.checkHistoryImport').at(-1).params.import_head).toBe(text);
  expect(telegram.requestsOf('messages.checkHistoryImportPeer')[0].params.peer.user_id).toBe(bob.id);
  expect(telegram.requestsOf('upload.saveFilePart')).toHaveLength(0);
  const pending = telegram.hold('messages.uploadImportedMedia');
  await page.getByTestId('import-start').click();
  await expect(page.locator('.history-import progress')).toBeVisible();
  await pending.next();
  await expect(page.locator('.history-import progress')).toHaveJSProperty('value', Math.floor(100 * (text.length + 4) / (text.length + 9)));
  pending.release();
  await expect(page.getByTestId('import-done')).toBeVisible();
  const init = await telegram.request('messages.initHistoryImport');
  expect(init.params.media_count).toBe(2);
  const media = await telegram.request('messages.uploadImportedMedia');
  expect(telegram.requestsOf('messages.uploadImportedMedia').map(({params}) => params.file_name)).toEqual(['list.pdf', 'notes.pdf']);
  const start = await telegram.request('messages.startHistoryImport');
  expect(start.params.import_id).toBe(media.params.import_id);
  const job = world.account(alice.id).imports.get(start.params.import_id);
  expect(job.started).toBe(true);
  expect(new TextDecoder().decode(job.bytes)).toBe(text);
});
