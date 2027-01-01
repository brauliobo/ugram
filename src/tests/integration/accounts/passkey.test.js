import {installWebAuthn} from '../../fakes/webAuthn';

const webAuthn = installWebAuthn();

const {loggedOut, seeChats} = await import('./signIn');

it('signs in with a passkey through the browser WebAuthn API', async() => {
  const {server, user} = await loggedOut((server, alice) => {
    alice.dcId = 4;
    alice.passkey = webAuthn.createCredential({userHandle: `4:${alice.id}:ab?`});
  });

  await user.click('[data-testid=auth-passkey-button]');

  await seeChats(user);
  await user.gone('#auth-flow-root');
  expect(server.requestsOf('auth.initPasskeyLogin')).toHaveLength(1);
  expect(server.requestsOf('auth.finishPasskeyLogin')).toHaveLength(1);
});
