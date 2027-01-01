import {loggedOut, seeChats} from './signIn';
import {scanLoginQr} from '../../telegramApi/world/login';

it('recovers QR login when importLoginToken fails with AUTH_TOKEN_EXPIRED', async() => {
  const {server, user, alice} = await loggedOut((server, alice) => {
    alice.dcId = 4;
  });

  await user.see('[data-testid=auth-sign-qr-card]');
  await server.request('auth.exportLoginToken');
  server.failNext('auth.importLoginToken', 'AUTH_TOKEN_EXPIRED');
  scanLoginQr(server, alice);

  await server.request('auth.exportLoginToken', (_params, request) => request.dcId === 4);
  scanLoginQr(server, alice);

  await seeChats(user);
  await user.gone('#auth-flow-root');
  expect(server.requestsOf('auth.importLoginToken').map((request) => request.error?.type)).toEqual(['AUTH_TOKEN_EXPIRED']);
});
