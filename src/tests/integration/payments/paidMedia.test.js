import {boot} from '../app';
import {openChat} from '../chat';
import {dismissPaymentToast} from './setup';
import {TelegramServer} from '../../telegramApi/server';
import {paymentsWorld} from '../../telegramApi/world/payments';

it('unlocks paid media in a channel with Stars and opens its receipt', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const pw = paymentsWorld(world);
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  pw.creditStars(alice.id, 100, {title: 'Initial Stars', notify: false});

  const channel = world.addChannel({title: 'Media Club', creator: bob, members: [alice], username: 'media_club'});
  pw.addPaidMediaMessage(bob.id, channel.peer, {starsAmount: 40, text: 'Exclusive photo'});

  const {user} = await boot({server, accounts: [alice]});

  await openChat(user, 'Media Club');
  await user.see('.bubble.is-invoice .attachment.is-buy', '40');
  await user.click('.bubble.is-invoice .attachment.is-buy');
  await user.see('[data-testid="stars-pay-popup-content"]', '40 ★');
  server.failNext('payments.sendStarsForm', 'BALANCE_TOO_LOW');
  await user.click('[data-testid="stars-pay-confirm"]');
  await user.see('[data-testid="stars-pay-popup-content"] [role="alert"]');
  expect(pw.ledger(alice.id).starsBalance).toBe(100);
  const hold = server.hold('payments.sendStarsForm');
  const button = await user.see('[data-testid="stars-pay-confirm"]');
  button.click();
  button.click();
  await hold.next();
  expect(server.requestsOf('payments.sendStarsForm')).toHaveLength(2);
  hold.release();
  await user.gone('[data-testid="stars-pay-popup-content"]');

  await user.gone('.bubble.is-invoice .attachment.is-buy');
  expect(pw.ledger(alice.id).starsBalance).toBe(60);

  await user.see('.bubble.service .is-receipt-link');
  await dismissPaymentToast(user);

  await user.click('.bubble.service .is-receipt-link');
  await user.see('[data-testid="stars-pay-popup-content"]');
  await user.see('[data-testid="stars-pay-confirm"]', 'OK');
  expect(server.requestsOf('payments.getPaymentReceipt')).toHaveLength(1);
  await user.click('[data-testid="stars-pay-confirm"]');
  await user.gone('[data-testid="stars-pay-popup-content"]');
});
