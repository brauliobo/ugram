import {expect, test} from '../telegram';
import {downloadDocument, expectDownloadFailure, openDocument} from './cdnDocument';

test('rejects a redirect when the origin has no matching CDN key', async({page, telegram, boot}) => {
  const {doc} = await openDocument({page, telegram, boot}, 3_200_000, {unknownDc: true});
  await downloadDocument(page, doc);
  await expectDownloadFailure(page);
  expect(telegram.requestsOf('help.getCdnConfig').length).toBeGreaterThan(0);
  expect(telegram.requestsOf('upload.getCdnFile')).toHaveLength(0);
});
