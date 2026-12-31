import {PHONE, choosePhone, loggedOut, paramsOf, submitPhone} from './signIn';

it('asks for another code too often, and reports a code that never arrived', async() => {
  const {server, user} = await loggedOut();
  await choosePhone(user);
  await submitPhone(user, PHONE);

  server.failNext('auth.resendCode', 'FLOOD_WAIT_3600');
  await user.click('[data-testid=auth-resend-code] a', 'Resend code');
  await user.see('[data-testid=auth-code-error]', 'Too many attempts');
  await user.see('[data-testid=auth-resend-code]', 'Resend code in');

  await user.click('[data-testid=auth-edit-phone]');
  await submitPhone(user, '+1 555 010 0009');
  await user.click('[data-testid=auth-resend-code] a', 'get the code?');
  await user.see('[data-testid=auth-resend-code]', 'We reported the missing code');
  expect(paramsOf(server, 'auth.reportMissingCode')).toMatchObject([{mnc: 'none'}]);
});
