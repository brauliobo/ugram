import {boot} from '../app';
import {TelegramServer} from '../../telegramApi/server';
import {twoStepPassword} from '../../telegramApi/world/srp';
import {seeChats, submitPassword} from './signIn';

it('asks for the two-step password when signing in from a web auth token link', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  alice.webToken = 'web-token-2fa';
  alice.password = twoStepPassword('correct horse', {hint: 'four horses'});
  server.world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello Alice'});

  history.replaceState(null, '', `#?tgWebAuthToken=web-token-2fa&tgWebAuthDcId=2&tgWebAuthUserId=${alice.id}`);
  onTestFinished(() => {
    if(location.hash) history.replaceState(null, '', '/');
  });

  const {user} = await boot({server});

  await user.see('[data-testid=auth-password-card] label', 'four horses');
  await submitPassword(user, 'correct horse');

  await seeChats(user);
  await user.gone('#auth-flow-root');
  expect(server.requestsOf('auth.importWebTokenAuthorization').map((request) => request.params.web_auth_token)).toEqual(['web-token-2fa']);
  expect(location.hash).toBe('');
});
