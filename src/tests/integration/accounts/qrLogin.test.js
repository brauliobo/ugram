import {loggedOut, seeChats} from './signIn';
import {scanLoginQr} from '../../telegramApi/world/login';

it('renews an expired QR login token and signs in once scanned', async() => {
  let hold;
  const {server, user, alice} = await loggedOut((server) => {
    server.loginTokenLifetime = 0;
    hold = server.hold('auth.exportLoginToken');
  });

  await user.see('[data-testid=auth-sign-qr-card]');
  const first = await hold.next();
  first.respond();
  const second = await hold.next();
  const firstToken = Buffer.from(first.session.loginToken.token);

  server.loginTokenLifetime = 30;
  second.respond();
  const third = await hold.next();
  const renewedToken = Buffer.from(third.session.loginToken.token);
  expect(renewedToken.equals(firstToken)).toBe(false);

  scanLoginQr(server, alice);
  hold.release();

  await seeChats(user);
  await user.gone('#auth-flow-root');
});
