import {boot} from '../app';
import {openChat, peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {peerKey} from '../../telegramApi/world/entities';
import {setPeerSettings} from '../../telegramApi/world/contacts';

it('shows the peer settings action bar for a stranger and hides it on dismiss', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const charlie = world.addUser({firstName: 'Charlie', phone: '15550100003'});
  setPeerSettings(world, alice.id, peerKey(peerUser(charlie)), {add_contact: true, block_contact: true});
  world.send(charlie.id, peerUser(alice), {text: 'Hi Alice'});

  const {user} = await boot({server, accounts: [alice]});

  await openChat(user, 'Charlie');
  await user.see('.pinned-actions-buttons:not(.hide) .pinned-actions-button', 'Add to contacts');
  await user.see('.pinned-actions-buttons:not(.hide) .pinned-actions-button', 'Block user');
  expect(server.requestsOf('messages.getPeerSettings').length).toBe(1);

  await user.click('.pinned-actions-close');
  await server.request('messages.hidePeerSettingsBar');
  await user.see('.pinned-actions-buttons.hide');
});
