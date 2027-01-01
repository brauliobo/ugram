import {boot} from '../app';
import {openChat, peerUser, send} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {setStarsBalance, starsBalance} from '../../telegramApi/world/reactions';

it('M19b: sends paid messages and confirms a server price change before resending', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  bob.sendPaidMessagesStars = 5;
  setStarsBalance(server.world, alice.id, 25);

  server.world.send(bob.id, peerUser(alice), {text: 'Ping'});
  server.world.read(alice.id, peerUser(bob));

  const {user} = await boot({server, accounts: [alice]});
  await openChat(user, 'Bob');

  // 1. Send a paid message at the initial price of 5 stars.
  await user.see('.input-field-placeholder', '5');
  await send(user, 'Paid hello');
  await user.see('.popup-confirmation .popup-button.btn.primary');
  await user.click('.popup-confirmation .popup-button.btn.primary');
  await user.gone('.popup-confirmation');
  await user.see('.bubble.is-out.is-sent .translatable-message', 'Paid hello');
  const firstPaidMsg = await server.request('messages.sendMessage', (p) => p.message === 'Paid hello');
  expect(firstPaidMsg.params.allow_paid_stars).toBe(5);
  expect(starsBalance(server.world, alice.id)).toBe(20);

  // 2. Bob raises his message price to 12 stars on the server; Alice sees ALLOW_PAYMENT_REQUIRED_12,
  // sees the new price (12), and clicks Resend to accept and pay 12 stars.
  bob.sendPaidMessagesStars = 12;
  await send(user, 'Price change msg');
  await user.see('.popup-confirmation .popup-button.btn.primary');
  await user.click('.popup-confirmation .popup-button.btn.primary');
  await user.gone('.popup-confirmation');

  await user.see('[data-testid="price-change-resend"]');
  await user.see('.input-field-placeholder', '12');
  const attempts = () => server.requestsOf('messages.sendMessage').filter(({params}) => params.message === 'Price change msg');
  expect(attempts().map(({error}) => error?.type)).toEqual(['ALLOW_PAYMENT_REQUIRED_12']);
  expect(starsBalance(server.world, alice.id)).toBe(20);
  await user.click('[data-testid="price-change-resend"]');
  await user.see('.popup-confirmation .popup-button.btn.primary');
  await user.click('.popup-confirmation .popup-button.btn.primary');
  await user.gone('.popup-confirmation');
  await user.see('.bubble.is-out.is-sent .translatable-message', 'Price change msg');
  const acceptedMsg = await server.request('messages.sendMessage', (p) => p.message === 'Price change msg' && p.allow_paid_stars === 12);
  expect(acceptedMsg.params.allow_paid_stars).toBe(12);
  expect(starsBalance(server.world, alice.id)).toBe(8);
  expect(attempts().map(({params}) => params.allow_paid_stars)).toEqual([5, 12]);
  const history = server.world.history(bob.id, peerUser(alice));
  expect(history.filter((item) => item.message === 'Price change msg')).toHaveLength(1);
});
