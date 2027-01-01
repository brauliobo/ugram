import {expect, test} from '../telegram';
import {expectOriginDownload, openDocument} from './cdnDocument';

test('downloads directly when the CDN does not answer', async({page, telegram, boot}) => {
  const stalled = telegram.hold('upload.getCdnFile');
  const file = await openDocument({page, telegram, boot}, 150001);
  await expectOriginDownload(page, file);
  expect(stalled.requests.length).toBeGreaterThan(0);
  stalled.release();
});
