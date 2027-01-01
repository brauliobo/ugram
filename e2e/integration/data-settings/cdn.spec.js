import {buffer} from 'node:stream/consumers';
import {expect, test} from '../telegram';
import {downloadDocument, openDocument} from './cdnDocument';

test('downloads a redirected document over an anonymous CDN session and verifies the saved bytes', async({page, telegram, boot}) => {
  const {bytes, doc} = await openDocument({page, telegram, boot}, 150001);
  await expect(doc).toHaveClass(/downloaded/);
  const save = page.waitForEvent('download');
  await downloadDocument(page, doc);
  const file = await save;
  expect(bytes.equals(await buffer(await file.createReadStream()))).toBe(true);
  expect(telegram.requestsOf('help.getCdnConfig')).toHaveLength(1);
  expect(telegram.requestsOf('upload.getCdnFile').every((request) => request.dcId === telegram.world.cdn.id)).toBe(true);
  expect(telegram.requestsOf('upload.reuploadCdnFile').length).toBeGreaterThan(0);
  expect(telegram.requestsOf('upload.getCdnFileHashes')).toHaveLength(1);
  expect(telegram.requestsOf('upload.getFileHashes')).toHaveLength(1);
});
