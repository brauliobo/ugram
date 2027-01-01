import {buffer} from 'node:stream/consumers';
import {randomBytes} from 'node:crypto';
import {expect} from '../telegram';
import {redirectDocument} from '../../../src/tests/telegramApi/world/cdn';

export async function openDocument({page, telegram, boot}, size, options) {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const bytes = randomBytes(size);
  const sent = world.files.media.sendDocument(bob, alice, {fileName: 'notes.bin', mimeType: 'application/octet-stream', bytes});
  redirectDocument(world, sent.message.media.document, options);
  const id = String(sent.message.media.document.id);
  const requests = () => telegram.requestsOf('upload.getFile').filter(({params}) => String(params.location.id) === id);
  const next = options?.refuse && world.files.media.sendDocument(bob, alice, {
    fileName: 'second.bin', mimeType: 'application/octet-stream', minBytes: 3_200_000
  });
  if(next) {
    redirectDocument(world, next.message.media.document);
    telegram.refusedDcs.add(world.cdn.id);
  }
  await boot([alice]);
  await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();
  const doc = page.locator('.bubble .document', {hasText: 'notes.bin'});
  await expect(doc).toBeVisible();
  return {bytes, doc, requests, next};
}

export async function saveDocument(page, doc) {
  const save = page.waitForEvent('download', {timeout: 15000});
  await doc.click({button: 'right'});
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: /Download/}).click();
  return buffer(await (await save).createReadStream());
}

export async function expectOriginDownload(page, {doc, bytes, requests}) {
  await expect(doc).toHaveClass(/downloaded/);
  expect(bytes.equals(await saveDocument(page, doc))).toBe(true);
  const redirected = requests().find(({params}) => params.pFlags?.cdn_supported);
  expect(redirected).toBeDefined();
  expect(requests().some(({params, dcId}) => dcId === redirected.dcId && !params.pFlags?.cdn_supported &&
    params.offset === redirected.params.offset && params.limit === redirected.params.limit)).toBe(true);
}
