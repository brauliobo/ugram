import {expect, test} from '../telegram';
import {downloadDocument, expectDownloadFailure, openDocument} from './cdnDocument';

test('rejects corrupt CDN bytes before saving the document', async({page, telegram, boot}) => {
  const {doc} = await openDocument({page, telegram, boot}, 3_200_000, {corrupt: true});
  await downloadDocument(page, doc);
  await expectDownloadFailure(page);
  expect(telegram.requestsOf('upload.getCdnFileHashes').length).toBeGreaterThan(0);
});
