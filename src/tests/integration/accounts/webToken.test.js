import {boot} from '../app';
import {TelegramServer} from '../../telegramApi/server';
import {seeChats} from './signIn';

it('signs in from a web auth token link and clears the token from the hash', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  alice.webToken = 'web-token-123';
  server.world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello Alice'});

  // Replace the URL directly (as opening a link does) so jsdom queues no async popstate task on teardown.
  history.replaceState(null, '', `#?tgWebAuthToken=web-token-123&tgWebAuthDcId=2&tgWebAuthUserId=${alice.id}`);
  onTestFinished(() => {
    if(location.hash) history.replaceState(null, '', '/');
  });

  const {user} = await boot({server});

  await seeChats(user);
  await user.gone('#auth-flow-root');
  expect(server.requestsOf('auth.importWebTokenAuthorization').map((request) => request.params.web_auth_token)).toEqual(['web-token-123']);
  expect(location.hash).toBe('');
});
