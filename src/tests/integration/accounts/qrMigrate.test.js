import {loggedOut, seeChats} from './signIn';
import {scanLoginQr} from '../../telegramApi/world/login';

it('migrates a QR login to the account data centre and signs in', async() => {
  const {server, user, alice} = await loggedOut((server, alice) => {
    alice.dcId = 4;
  });

  await user.see('[data-testid=auth-sign-qr-card]');
  await server.request('auth.exportLoginToken');
  scanLoginQr(server, alice);

  await seeChats(user);
  await user.gone('#auth-flow-root');
  expect(server.requestsOf('auth.importLoginToken').map((request) => request.dcId)).toContain(4);
});
