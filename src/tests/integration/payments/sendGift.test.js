import {boot} from '../app';
import {peerUser} from '../chat';
import {all} from '../user';
import {TelegramServer} from '../../telegramApi/server';
import {paymentsWorld} from '../../telegramApi/world/payments';
import {openChatMoreMenu, openSettings} from './setup';

it('sends Star Gifts and Premium gifts from Settings and chat with recipient search, disallowed filtering and ledger updates', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const pw = paymentsWorld(world);
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', username: 'bob_gifts', phone: '15550100002'});
  bob.disallowedGifts = {disallow_limited_stargifts: true, disallow_unique_stargifts: true};
  const dave = world.addUser({firstName: 'Dave', username: 'dave_nogifts', phone: '15550100003'});
  dave.disallowedGifts = {
    disallow_unlimited_stargifts: true,
    disallow_limited_stargifts: true,
    disallow_unique_stargifts: true,
    disallow_premium_gifts: true
  };
  const carol = world.addUser({firstName: 'Carol', username: 'carol_gifts', phone: '15550100004'});
  const erin = world.addUser({firstName: 'Erin', username: 'erin_gifts', phone: '15550100005'});
  alice.contacts.add(bob.id);
  alice.contacts.add(dave.id);
  world.send(carol.id, peerUser(alice), {text: 'Hi Alice'});
  pw.creditStars(alice.id, 10, {title: 'Small Start', notify: false});

  const {user} = await boot({server, accounts: [alice]});

  // Settings -> Premium plans from help.getPremiumPromo, then back to Send a Gift.
  await openSettings(user);
  await user.see('[data-testid="settings-row-stars"]', '10');
  await user.click('[data-testid="settings-row-premium"]');
  await user.see('[data-testid="settings-premium-plan-12"]', '$29.99');
  await user.click('[data-testid="settings-action-popup"] button[aria-label="Close"]');
  await user.gone('[data-testid="settings-action-popup"]');

  // Send a Gift from Settings: check recipient search via contacts.search, disallowed filtering, and BALANCE_TOO_LOW.
  await user.click('[data-testid="settings-row-send-gift"]');
  await user.see('[data-testid="settings-action-popup"] [data-testid="settings-gift-recipient-search"]');
  await user.gone(`[data-testid="settings-gift-recipient-${erin.id}"]`);
  await user.type('[data-testid="settings-gift-recipient-search"]', 'erin');
  await user.see(`[data-testid="settings-gift-recipient-${erin.id}"]`, 'Erin');
  expect(server.requestsOf('contacts.search').length).toBeGreaterThan(0);

  await user.type('[data-testid="settings-gift-recipient-search"]', '');
  await user.click(`[data-testid="settings-gift-recipient-${dave.id}"]`);
  await user.see('[data-testid="settings-action-popup"]', 'accept gifts');

  await user.click('[data-testid="settings-action-popup"] button[aria-label="Back"]');
  await user.type('[data-testid="settings-gift-recipient-search"]', 'bob');
  await user.see(`[data-testid="settings-gift-recipient-${bob.id}"]`, 'Bob');
  await user.click(`[data-testid="settings-gift-recipient-${bob.id}"]`);
  await user.see('[data-testid="settings-gift-option-star-1001"]', 'Sweet Rose');
  await user.see('[data-testid="settings-gift-option-star-1001"]', '25');
  await user.gone('[data-testid="settings-gift-option-star-1002"]');

  await user.click('[data-testid="settings-gift-option-star-1001"]');
  await user.click('[data-testid="settings-gift-send"]');
  await user.see('[data-testid="settings-action-popup"]', 'BALANCE_TOO_LOW');
  expect(pw.ledger(alice.id).starsBalance).toBe(10);

  // Top up Stars live and retry sending Sweet Rose (25 Stars) -> balance 10 + 100 - 25 = 85; busy send blocks Back/close.
  pw.creditStars(alice.id, 100, {title: 'Gift Topup'});
  await user.see('[data-testid="settings-row-stars"]', '110');
  const sendHold = server.hold('payments.sendStarsForm');
  await user.click('[data-testid="settings-gift-send"]');
  await sendHold.next();
  await user.click('[data-testid="settings-action-popup"] button[aria-label="Back"]');
  await user.see('[data-testid="settings-gift-send"]');
  sendHold.release();
  await user.gone('[data-testid="settings-action-popup"]');
  expect(pw.ledger(alice.id).starsBalance).toBe(85);
  await user.see('[data-testid="settings-row-stars"]', '85');

  // Credit Stars for sending limited upgraded gift + Premium gift from chat menu with Carol.
  pw.creditStars(alice.id, 1100, {title: 'Large Gift Budget'});
  expect(pw.ledger(alice.id).starsBalance).toBe(1185);

  await openChatMoreMenu(user, 'Carol', 'Send a Gift');
  await user.see('[data-testid="send-gift-popup-content"]');
  await user.see('[data-testid="send-gift-premium-card"]', '1 000');
  await user.see('[data-stargift-grid-item="1001"]', '25');
  await user.see('[data-stargift-grid-item="1002"]', '50');
  await user.see('[data-stargift-grid-item="1003"]', 'sold out');
  expect(all('[data-testid="send-gift-popup-content"] h2, [data-testid="send-gift-popup-content"] h3').map((el) => el.textContent.trim())).not.toContain('Buy a Gift');

  // Category filter tab switches to collectibles only, hiding unlimited Sweet Rose (1001).
  await user.click('[data-testid="send-gift-tab-collectibles"]');
  await user.gone('[data-stargift-grid-item="1001"]');
  await user.see('[data-stargift-grid-item="1002"]');

  // Choose Heart Locket (50 Stars + 25 prepaid upgrade = 75 Stars) and enter a custom message.
  await user.click('[data-stargift-grid-item="1002"]');
  await user.see('[data-testid="send-gift-confirm-form"] .send-gift-preview-price', '75');
  await user.type('[data-testid="send-gift-confirm-form"] textarea', 'Happy Birthday!');
  await user.click('[data-testid="send-gift-submit"]');
  await user.gone('[data-testid="send-gift-popup-content"]');
  expect(pw.ledger(alice.id).starsBalance).toBe(1110);
  await user.see('.bubble.service', 'Happy Birthday!');

  // Reopen Send a Gift in Carol's chat and gift 3 months of Telegram Premium paid with 1 000 Stars.
  await openChatMoreMenu(user, 'Carol', 'Send a Gift');
  await user.click('[data-testid="send-gift-premium-card"]', '1 000');
  await user.click('[data-testid="send-gift-confirm-form"] .standard-checkbox input[type="checkbox"]');
  await user.see('[data-testid="send-gift-confirm-form"] .send-gift-preview-price', '1 000');
  await user.click('[data-testid="send-gift-submit"]');
  await user.gone('[data-testid="send-gift-popup-content"]');
  expect(pw.ledger(alice.id).starsBalance).toBe(110);
  await user.see('.bubble.service', '3 months Premium');
});
