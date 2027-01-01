import {captureThemes} from './helpers';
import {test, expect} from '../telegram';

test.use({viewport: {width: 390, height: 844}});

test('reports a profile on a narrow screen in both themes', async({page, telegram, boot}, info) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello'});
  await boot([alice]);
  await page.locator('#column-left .chatlist-chat', {hasText: 'Bob'}).click();
  await page.locator('.chat.active .chat-info').click();
  await page.locator('[data-profile-action="more"]').click();
  await page.locator('.profile-more-menu button', {hasText: 'Report'}).click();
  const other = page.locator('.popup-report-ad-option-row', {hasText: 'Other'});
  await expect(other).toBeInViewport();
  await captureThemes(page, info, 'report');
  await other.click();
  const send = page.getByTestId('report-ad-send-button');
  await expect(send).toBeDisabled();
  await page.getByTestId('report-ad-comment-input').fill('Example description');
  await send.click();
  await expect(page.getByTestId('report-ad-popup-content')).toBeHidden();
  expect(telegram.requestsOf('account.reportPeer')[0].params.message).toBe('Example description');
});
