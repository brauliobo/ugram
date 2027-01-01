import {expect, test} from '../telegram';
import {paymentsWorld} from '../../../src/tests/telegramApi/world/payments';

test.use({viewport: {width: 390, height: 844}});

test('checks dice returns and available funds before choosing a stake', async({page, telegram, boot}) => {
  page.setDefaultTimeout(15000);
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob'});
  alice.diceGame = {
    _: 'messages.emojiGameDiceInfo', pFlags: {}, game_hash: 'round-one',
    prev_stake: 100000000, current_streak: 1, plays_left: 3,
    params: [0, 0, 0, 1000, 1500, 2000, 10000]
  };
  paymentsWorld(world).creditTon(alice.id, 2000000000, {notify: false});
  world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {
    media: {_: 'messageMediaDice', pFlags: {}, emoticon: '🎲', value: 5}
  });
  await boot([alice]);
  await page.locator('.chatlist-chat').filter({hasText: 'Bob'}).click();
  const dice = page.locator('.chat.active .bubble[data-dice] .attachment');
  await expect(dice).toBeVisible();
  expect(telegram.requestsOf('messages.getEmojiGameInfo')).toHaveLength(0);
  await dice.click();
  const popup = page.getByTestId('dice-game');
  await expect(popup).toContainText('×1.5');
  await expect(popup).toContainText('Plays left: 3');
  await popup.getByLabel('Your stake (TON)').fill('3');
  await expect(popup).toContainText('Insufficient TON balance');
  expect(telegram.requestsOf('messages.sendMedia')).toHaveLength(0);
  await popup.getByLabel('Your stake (TON)').fill('0.25');
  await popup.getByText('Roll for 0.25 TON').click();
  await expect(popup).toHaveCount(0);
  await expect(page.locator('.chat.active .bubble.is-out[data-dice]')).toBeVisible();
  const {media} = telegram.requestsOf('messages.sendMedia')[0].params;
  expect(media).toMatchObject({_: 'inputMediaStakeDice', game_hash: 'round-one', ton_amount: 250000000});
  expect(media.client_seed).toHaveLength(32);
});
