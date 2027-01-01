import {expect, test} from '../telegram';
import {expectOriginDownload, openDocument, saveDocument} from './cdnDocument';

test('uses the origin for this and subsequent files when the CDN refuses connections', async({page, telegram, boot}) => {
  const file = await openDocument({page, telegram, boot}, 150001, {refuse: true});
  await expectOriginDownload(page, file);
  expect(telegram.refusedConnections.has(telegram.world.cdn.id)).toBe(true);
  const doc = page.locator('.bubble .document', {hasText: 'second.bin'});
  const bytes = await saveDocument(page, doc);
  expect(bytes.length).toBe(Number(file.next.message.media.document.size));
  const id = String(file.next.message.media.document.id);
  const parts = telegram.requestsOf('upload.getFile').filter(({params}) => String(params.location.id) === id);
  expect(parts.length).toBeGreaterThan(0);
  expect(parts.every(({params}) => !params.pFlags?.cdn_supported)).toBe(true);
});
