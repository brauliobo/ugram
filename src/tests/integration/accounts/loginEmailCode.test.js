import {PHONE, choosePhone, loggedOut, paramsOf, seeChats, submitPhone, typeCode} from './signIn';

it('signs in with the code sent to the login email', async() => {
  const {server, user} = await loggedOut((server, alice) => {
    alice.loginEmail = {pattern: 'a***@example.com', resetPeriod: 604800};
  });
  await choosePhone(user);
  await submitPhone(user, PHONE);
  await user.see('[data-testid=auth-code-card]', 'check your email');

  await typeCode(user, '12345');

  await seeChats(user);
  expect(paramsOf(server, 'auth.signIn')).toMatchObject([{email_verification: {code: '12345'}}]);
});
