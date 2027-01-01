import {boot} from '../app';
import {TelegramServer} from '../../telegramApi/server';
import {paymentsWorld} from '../../telegramApi/world/payments';
import {unixTime} from '../../telegramApi/world/login';
import {openSettings} from './setup';

it('opens a transaction and manages paged subscriptions without paying twice', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice'});
  const bob = world.addUser({firstName: 'Bob'});
  const pw = paymentsWorld(world);
  pw.creditStars(alice.id, 50, {title: 'Bonus', notify: false});
  const ledger = pw.ledger(alice.id);
  for(const title of ['Journal', 'Recipes', 'Travel']) {
    const channel = world.addChannel({title, creator: bob});
    ledger.subscriptions.push({
      _: 'starsSubscription',
      id: title,
      peer: channel.peer,
      pFlags: {can_refulfill: title === 'Travel'},
      until_date: unixTime() + 86400,
      pricing: {_: 'starsSubscriptionPricing', amount: 25, period: 2592000}
    });
  }
  const {user} = await boot({server, accounts: [alice]});
  await openSettings(user);
  await user.click('[data-testid="settings-row-stars"]');
  await user.click('.settings-overview-transaction', 'Bonus');
  const confirm = '[data-testid="stars-pay-confirm"]';
  const details = '[data-testid="stars-pay-popup-content"]';
  await user.see(details, ledger.starsTransactions[0].id);
  expect(server.requestsOf('payments.getStarsTransactionsByID')[0].params.id[0].id).toBe(ledger.starsTransactions[0].id);
  await user.click(confirm);
  const row = '.settings-overview-wallet section button';
  await user.click(row, 'Journal');
  await user.see(details, '25 ★');
  await user.click(confirm, 'Cancel Subscription');
  await user.see(row, 'expires on');
  await user.click(row, 'Journal');
  await user.click(confirm, 'RENEW SUBSCRIPTION');
  await user.gone(row, 'expires on');
  expect(server.requestsOf('payments.changeStarsSubscription').map(({params}) => params.canceled)).toEqual([true, false]);
  await user.click(row, 'Show more');
  await user.click(row, 'Travel');
  await user.click(confirm, 'Rejoin channel');
  await user.gone(details);
  expect(server.requestsOf('payments.fulfillStarsSubscription').map(({params}) => params.subscription_id)).toEqual(['Travel']);
  expect(ledger.starsBalance).toBe(50);
});
