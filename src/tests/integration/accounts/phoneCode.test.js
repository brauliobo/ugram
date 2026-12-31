import {PHONE, choosePhone, loggedOut, paramsOf, seeChats, submitPhone, typeCode} from './signIn';

it('signs in by phone after an invalid number, a mistyped one, a wrong code and a resend', async() => {
  const {server, user} = await loggedOut();
  await choosePhone(user);

  await submitPhone(user, '+1 23');
  await user.see('[data-testid=auth-sign-in] label', 'Phone Number Invalid');

  await submitPhone(user, '+1 555 010 0009');
  await user.see('[data-testid=auth-code-card]', 'We have sent you an SMS');
  await user.click('[data-testid=auth-edit-phone]');

  await submitPhone(user, PHONE);
  await user.see('[data-testid=auth-code-card] h4', '+1 555');
  await user.see('[data-testid=auth-code-card]', 'We have sent you a message in Telegram');

  await typeCode(user, '00000');
  await user.see('[data-testid=auth-code-error]', 'Invalid code');

  await user.click('[data-testid=auth-resend-code] a', 'Resend code');
  await user.see('[data-testid=auth-code-card]', 'We have sent you an SMS');
  await typeCode(user, '12345');

  await seeChats(user);
  const [mistyped, sent] = paramsOf(server, 'auth.sendCode').slice(1);
  expect(paramsOf(server, 'auth.cancelCode')).toMatchObject([{phone_number: mistyped.phone_number}]);
  expect(paramsOf(server, 'auth.resendCode')).toMatchObject([{phone_number: sent.phone_number}]);
  expect(paramsOf(server, 'auth.signIn').map(({phone_code}) => phone_code)).toEqual(['00000', '12345']);
});
