import {PHONE, choosePhone, loggedOut, seeChats, submitPhone} from './signIn';

it('signs in immediately when the server authorizes the phone number without a code', async() => {
  const {server, user} = await loggedOut((server, alice) => {
    alice.immediateSignIn = true;
  });
  await choosePhone(user);
  await submitPhone(user, PHONE);

  await seeChats(user);
  await user.gone('#auth-flow-root');
  expect(server.requestsOf('auth.sendCode')).toHaveLength(1);
  expect(server.requestsOf('auth.signIn')).toHaveLength(0);
});
