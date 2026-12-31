import {boot} from './app';
import {peerUser} from './chat';
import {all, texts} from './user';
import {TelegramServer} from '../telegramApi/server';

it('lists chats newest first with their last message and unread count', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  const carol = server.world.addUser({firstName: 'Carol', phone: '15550100003'});
  const club = server.world.addGroup({title: 'Book club', creator: alice, members: [bob, carol]});
  server.world.send(bob.id, peerUser(alice), {text: 'First from Bob'});
  server.world.send(carol.id, club.peer, {text: 'New chapter tonight'});
  server.world.send(bob.id, peerUser(alice), {text: 'Second from Bob'});
  const {user} = await boot({server, accounts: [alice]});

  await user.see('.chatlist-chat .dialog-subtitle', 'New chapter tonight');
  await user.see('.chatlist-chat .dialog-subtitle', 'Second from Bob');

  expect(texts('.chatlist-chat .user-title')).toEqual(['Bob', 'Book club']);
  expect(all('.chatlist-chat', 'Bob')[0].querySelector('.dialog-subtitle-badge-unread').textContent).toBe('2');
  expect((await server.request('messages.getDialogs')).params.offset_peer._).toBe('inputPeerEmpty');
});
