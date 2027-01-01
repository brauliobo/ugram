import {boot} from './app';
import {TelegramServer} from '../telegramApi/server';

it('signs in with a phone number and code, and shows the chats', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  server.world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello Alice'});
  const {user} = await boot({server});

  await user.click('#auth-flow-root button', 'phone number');
  await user.type('[data-testid=auth-phone-input]', '+1 555 010 0001');
  await user.click('[data-testid=auth-submit]');
  await user.type('[data-testid=auth-code-input]', '12345');

  await user.see('.chatlist-chat .peer-title', 'Bob');
  await user.see('.chatlist-chat .dialog-subtitle', 'Hello Alice');
  expect(server.requestsOf('auth.sendCode').map((request) => request.params.phone_number)).toEqual(['+1 555 010 0001']);
  expect(server.requestsOf('auth.signIn').map((request) => request.params.phone_code)).toEqual(['12345']);
});
