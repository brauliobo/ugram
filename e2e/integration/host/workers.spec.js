import {readFileSync} from 'node:fs';
import {expect, test} from '../telegram';

test('downloads exported logs NDJSON file across page and worker', async({page, telegram, boot}) => {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100002'});
  telegram.world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello Alice'});
  await boot([alice]);

  await expect(page.locator('.chatlist-chat', {hasText: 'Bob'})).toContainText('Hello Alice');

  const downloadPromise = page.waitForEvent('download');
  await page.evaluate(() => window.downloadLogs());
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^tweb-logs-.*\.ndjson$/);

  const filePath = await download.path();
  const content = readFileSync(filePath, 'utf8');
  const firstLine = JSON.parse(content.split('\n')[0]);
  expect(firstLine).toMatchObject({__meta: true});
  expect(typeof firstLine.count).toBe('number');
});
