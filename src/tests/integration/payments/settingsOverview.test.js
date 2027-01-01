import {boot} from '../app';
import {all} from '../user';
import {TelegramServer} from '../../telegramApi/server';
import {paymentsWorld} from '../../telegramApi/world/payments';
import {openSettings} from './setup';

it('ignores stale Settings responses, shows service errors, opens and pages TON wallet, and updates live on Premium toggle', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const pw = paymentsWorld(world);
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  for(let i = 1; i <= 32; i++) {
    pw.creditTon(alice.id, 100000000n, {title: `Fragment Payout #${i}`, notify: false});
  }

  const {user} = await boot({server, accounts: [alice]});

  await openSettings(user);
  await user.see('[data-testid="settings-row-stars-ton"]', '3.2');

  // Start a slow Premium request, close it, open TON wallet, and ensure stale response does not override TON view.
  const promoHold = server.hold('help.getPremiumPromo');
  await user.click('[data-testid="settings-row-premium"]');
  await user.see('[data-testid="settings-action-popup"]');
  await promoHold.next();

  await user.click('[data-testid="settings-action-popup"] button[aria-label="Close"]');
  await user.gone('[data-testid="settings-action-popup"]');
  await user.click('[data-testid="settings-row-stars-ton"]');
  await user.see('[data-testid="settings-wallet-balance"]', '3.2');

  promoHold.release();
  await user.see('[data-testid="settings-wallet-balance"]', '3.2');
  await user.see('[data-testid="settings-wallet-history"]', 'Fragment Payout #32');
  expect(all('[data-testid="settings-wallet-history"] .settings-overview-transaction')).toHaveLength(30);
  await user.click('[data-testid="settings-wallet-load-more"]');
  await user.gone('[data-testid="settings-wallet-load-more"]');
  await user.see('[data-testid="settings-wallet-history"]', 'Fragment Payout #1');
  expect(all('[data-testid="settings-wallet-history"] .settings-overview-transaction')).toHaveLength(32);
  await user.click('[data-testid="settings-action-popup"] button[aria-label="Close"]');
  await user.gone('[data-testid="settings-action-popup"]');

  // Service error surfaces cleanly inside Settings action popup.
  server.failNext('payments.getStarsTransactions', 'PEER_ID_INVALID');
  await user.click('[data-testid="settings-row-stars-ton"]');
  await user.see('[data-testid="settings-action-popup"] [role="alert"]', 'PEER_ID_INVALID');
  await user.click('[data-testid="settings-action-popup"] button[aria-label="Close"]');
  await user.gone('[data-testid="settings-action-popup"]');

  // Reopen Premium plans and verify live Premium update switches the popup to subscribed copy.
  await user.click('[data-testid="settings-row-premium"]');
  await user.see('[data-testid="settings-premium-plan-12"]', '$29.99');
  alice.premium = true;
  world.publish(alice.id, {_: 'updateUser', user_id: alice.id});
  await user.gone('[data-testid="settings-premium-plan-12"]');
  await user.see('[data-testid="settings-row-premium"]', 'You are all set!');
});
