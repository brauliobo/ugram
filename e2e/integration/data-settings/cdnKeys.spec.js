import {expect, test} from '../telegram';
import {expectOriginDownload, openDocument} from './cdnDocument';

test('downloads directly when the origin has no matching CDN key', async({page, telegram, boot}) => {
  const file = await openDocument({page, telegram, boot}, 150001, {unknownDc: true});
  await expectOriginDownload(page, file);
  expect(telegram.requestsOf('help.getCdnConfig').length).toBeGreaterThan(0);
  expect(telegram.requestsOf('upload.getCdnFile')).toHaveLength(0);
});
