import {boot} from '../app';
import {openChat, peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {peerKey} from '../../telegramApi/world/entities';
import {setPeerSettings} from '../../telegramApi/world/contacts';

it('shows the paid-messages remove-fee bar and removes the fee exception on confirm', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const charlie = world.addUser({firstName: 'Charlie', phone: '15550100003'});
  setPeerSettings(world, alice.id, peerKey(peerUser(charlie)), {}, {charge_paid_message_stars: 10});
  world.send(charlie.id, peerUser(alice), {text: 'Hi Alice'});

  const {user} = await boot({server, accounts: [alice]});

  await openChat(user, 'Charlie');
  await user.see('.pinned-remove-fee-primary-button', 'Remove Fee');
  await user.click('.pinned-remove-fee-primary-button', 'Remove Fee');
  await server.request('account.getPaidMessagesRevenue', (p) => p.user_id?.user_id === charlie.id);

  await user.see('.popup-peer .popup-button', 'Confirm');
  await user.click('.popup-peer .popup-button', 'Confirm');

  const req = await server.request('account.toggleNoPaidMessagesException');
  expect(req.params.user_id?.user_id).toBe(charlie.id);
  await user.gone('.pinned-remove-fee-primary-button');
});
