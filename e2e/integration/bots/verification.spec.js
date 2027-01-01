import {expect, test} from '../telegram';

test('verifies an account with a custom description and revokes the same verification', async({page, telegram, boot}) => {
  page.setDefaultTimeout(15000);
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob'});
  const bot = world.addUser({firstName: 'VerifyBot', username: 'verify_bot', bot: true});
  bot.ownerId = alice.id;
  bot.botCanEdit = true;
  bot.botInfo = {verifier_settings: {
    _: 'botVerifierSettings', pFlags: {can_modify_custom_description: true},
    icon: '5269590556232664327', company: 'Acme', custom_description: 'Member'
  }};
  for(const user of [bob, bot]) world.send(user.id, {_: 'peerUser', user_id: alice.id}, {text: 'Welcome'});
  await boot([alice]);
  await page.locator('.chatlist-chat').filter({hasText: 'VerifyBot'}).click();
  await page.locator('.chat.active').getByRole('button', {name: 'Toggle info sidebar'}).click();
  await page.locator('#column-right .shared-media-container .sidebar-header .transition-item > button.btn-icon:not(.hide)').click();
  const edit = page.getByTestId('edit-bot-tab');
  const choose = async() => {
    await edit.getByText('Verify accounts').click();
    await page.locator('.popup-forward.active .row[data-peer-id]').filter({hasText: 'Bob'}).click();
  };
  await choose();

  const popup = page.getByTestId('bot-verify');
  await expect(popup).toContainText('Verify Bob on behalf of Acme?');
  await popup.getByLabel('Description').fill('Team member');
  await popup.locator('button').filter({hasText: 'Verify'}).click();
  await expect(popup).toHaveCount(0);
  await expect(page.locator('.toast')).toContainText('Verification added');
  await page.keyboard.press('Escape');
  await expect(page.locator('.toast')).toHaveCount(0);
  expect(telegram.requestsOf('bots.setCustomVerification')[0].params).toMatchObject({
    bot: {user_id: bot.id}, peer: {user_id: bob.id}, custom_description: 'Team member'
  });
  await choose();
  await expect(popup).toContainText('Remove verification from Bob on behalf of Acme?');
  await popup.locator('button').filter({hasText: 'Remove verification'}).click();
  await expect(popup).toHaveCount(0);
  await expect(page.locator('.toast')).toContainText('Verification removed');
  expect(telegram.requestsOf('bots.setCustomVerification')[1].params.custom_description).toBeUndefined();
  expect(bob.verification).toBeUndefined();
});
