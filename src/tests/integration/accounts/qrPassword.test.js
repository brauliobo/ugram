import {loggedOut, seeChats, submitPassword} from './signIn';
import {scanLoginQr} from '../../telegramApi/world/login';
import {twoStepPassword} from '../../telegramApi/world/srp';

it('asks for the two-step password after scanning a QR code', async() => {
  const {server, user, alice} = await loggedOut((server, alice) => {
    alice.password = twoStepPassword('correct horse', {hint: 'four horses'});
  });

  await user.see('[data-testid=auth-sign-qr-card]');
  await server.request('auth.exportLoginToken');
  scanLoginQr(server, alice);

  await user.see('[data-testid=auth-password-card] label', 'four horses');
  await submitPassword(user, 'correct horse');

  await seeChats(user);
  await user.gone('#auth-flow-root');
});
