import {expect, test} from '../telegram';
import {expectOriginDownload, openDocument} from './cdnDocument';

test('replaces corrupt CDN bytes with the original document', async({page, telegram, boot}) => {
  const file = await openDocument({page, telegram, boot}, 150001, {corrupt: true});
  await expectOriginDownload(page, file);
  expect(telegram.requestsOf('upload.getCdnFileHashes').length).toBeGreaterThan(0);
});
