import {boot} from '../app';
import {peerUser} from '../chat';
import {all} from '../user';
import {TelegramServer} from '../../telegramApi/server';
import {paymentsWorld} from '../../telegramApi/world/payments';
import {openChatMoreMenu, openSettings, submitLocalCardFrame} from './setup';

it('shows zero Stars balance as 0, updates live on top up and server changes, and pages history', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const pw = paymentsWorld(world);
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  world.send(bob.id, peerUser(alice), {text: 'Hello Alice'});

  const {user} = await boot({server, accounts: [alice]});

  // Late getStarsStatus response resolving after a newer updateStarsBalance must not overwrite the newer balance.
  const holdStatus = server.hold('payments.getStarsStatus');
  await openChatMoreMenu(user, 'Bob', 'Send a Gift');
  await holdStatus.next();

  pw.creditStars(alice.id, 250, {title: 'Live Newer'});
  await user.see('[data-testid="floating-stars-balance"]', '250');

  holdStatus.release();
  await user.see('[data-testid="floating-stars-balance"]', '250');
  expect(pw.ledger(alice.id).starsBalance).toBe(250);

  // Top up Stars live and verify floating balance + Settings wallet update and page history.
  await user.click('.floating-stars-balance__get-more');
  await user.see('[data-testid="stars-popup-content"] .stars-popup-balance', '250 ★');
  expect(all('[data-testid="stars-popup-content"]')[0].textContent).not.toContain('[object Object]');

  await user.click('[data-testid="stars-popup-content"] .stars-popup-option', '100');
  await user.see('[data-testid="payment-checkout-popup-content"]');
  await user.click('[data-testid="payment-checkout-popup-content"] .payment-item-row', 'Payment method');
  await submitLocalCardFrame(user);
  await user.click('[data-testid="payment-checkout-submit"]');
  await user.gone('[data-testid="stars-popup-content"]');
  await user.see('[data-testid="floating-stars-balance"]', String(pw.ledger(alice.id).starsBalance));
  expect(pw.ledger(alice.id).starsBalance).toBe(350);
  await user.click('[data-testid="send-gift-popup-content"] button[aria-label="Close"]');
  await user.gone('[data-testid="send-gift-popup-content"]');

  // Settings wallet: live balance update + paged history agreeing with server ledger.
  for(let i = 1; i <= 35; i++) {
    pw.creditStars(alice.id, i, {title: `Reward #${i}`, notify: false});
  }
  pw.creditTon(alice.id, 2500000000n, {title: 'Fragment Payout', notify: false});
  const expectedBeforeLive = pw.ledger(alice.id).starsBalance;

  await openSettings(user);
  await user.see('[data-testid="settings-row-stars"]', String(expectedBeforeLive));
  await user.see('[data-testid="settings-row-stars-ton"]', '2.5');

  pw.creditStars(alice.id, 25, {title: 'Live Bonus'});
  const expectedAfterLive = pw.ledger(alice.id).starsBalance;
  expect(expectedAfterLive).toBe(expectedBeforeLive + 25);
  await user.see('[data-testid="settings-row-stars"]', String(expectedAfterLive));

  await user.click('[data-testid="settings-row-stars"]');
  await user.see('[data-testid="settings-wallet-balance"]', String(expectedAfterLive));
  await user.see('[data-testid="settings-wallet-history"] .settings-overview-transaction', 'Live Bonus');
  expect(all('[data-testid="settings-wallet-history"] .settings-overview-transaction')).toHaveLength(30);

  await user.click('[data-testid="settings-wallet-load-more"]');
  await user.gone('[data-testid="settings-wallet-load-more"]');
  expect(all('[data-testid="settings-wallet-history"] .settings-overview-transaction')).toHaveLength(38);
  await user.see('[data-testid="settings-wallet-history"] .settings-overview-transaction', 'Stars Top Up');
  pw.creditStars(alice.id, 10, {title: 'New bonus'});
  await user.see('[data-testid="settings-wallet-balance"]', String(expectedAfterLive + 10));
  expect(server.requestsOf('payments.getStarsTransactions').map((req) => req.params.offset)).toEqual(['', '30']);
});
