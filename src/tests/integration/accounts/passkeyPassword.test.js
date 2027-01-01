import {installWebAuthn} from '../../fakes/webAuthn';

const webAuthn = installWebAuthn();

const {loggedOut, seeChats, submitPassword} = await import('./signIn');
const {twoStepPassword} = await import('../../telegramApi/world/srp');

it('asks for the two-step password after passkey sign-in', async() => {
  const {server, user} = await loggedOut((server, alice) => {
    alice.passkey = webAuthn.createCredential({userHandle: `2:${alice.id}`});
    alice.password = twoStepPassword('correct horse', {hint: 'four horses'});
  });

  await user.click('[data-testid=auth-passkey-button]');
  await user.see('[data-testid=auth-password-card] label', 'four horses');
  await submitPassword(user, 'correct horse');

  await seeChats(user);
  await user.gone('#auth-flow-root');
  expect(server.requestsOf('auth.finishPasskeyLogin')).toHaveLength(1);
});
