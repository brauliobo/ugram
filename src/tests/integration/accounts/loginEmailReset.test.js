import {PHONE, choosePhone, loggedOut, paramsOf, seeChats, submitPhone, typeCode} from './signIn';

it('resets a login email that is out of reach, and signs in by SMS once the wait is over', async() => {
  let email;
  const {server, user} = await loggedOut((server, alice) => {
    email = alice.loginEmail = {pattern: 'a***@example.com', resetPeriod: 604800};
  });
  await choosePhone(user);
  await submitPhone(user, PHONE);
  await user.see('[data-testid=auth-code-card]', 'check your email');

  await user.click('[data-testid=auth-reset-email] a');
  await user.click('.popup-confirmation button', 'Reset Email');
  await user.see('[data-testid=auth-reset-email]', 'Email will be reset in');

  await user.click('[data-testid=auth-reset-email] a', 'Reset now via SMS');
  await user.click('.popup-confirmation button', 'OK');
  await user.gone('.popup-confirmation');

  email.resetAt = 1;
  await user.click('[data-testid=auth-reset-email] a', 'Reset now via SMS');
  await user.see('[data-testid=auth-code-card]', 'We have sent you an SMS');
  await typeCode(user, '12345');

  await seeChats(user);
  expect(paramsOf(server, 'auth.resetLoginEmail')).toHaveLength(3);
});
