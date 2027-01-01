import {boot} from './app';
import {peerUser} from './chat';
import {texts} from './user';
import {TelegramServer} from '../telegramApi/server';

it('starts on the first of two accounts and offers the other in the menu', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const office = server.world.addUser({firstName: 'Office', phone: '15550100002'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100003'});
  const carol = server.world.addUser({firstName: 'Carol', phone: '15550100004'});
  server.world.send(bob.id, peerUser(alice), {text: 'Hello Alice'});
  server.world.send(carol.id, peerUser(office), {text: 'Hello Office'});
  const {user} = await boot({server, accounts: [alice, office]});
  await user.see('.chatlist-chat .dialog-subtitle', 'Hello Alice');

  await user.click('.sidebar-header .btn-menu-toggle');

  await user.see('.btn-menu-account-item', 'Office');
  expect(texts('.chatlist-chat .user-title')).toEqual(['Bob']);
});
