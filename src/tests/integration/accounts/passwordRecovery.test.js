import {passwordCard, paramsOf, seeChats, submitPassword, typeCode} from './signIn';

it('recovers a forgotten two-step password with the code sent by email', async() => {
  const {server, user} = await passwordCard({hint: 'four horses', email: 'a***@example.com'});
  await submitPassword(user, 'wrong horse');
  await user.see('[data-testid=auth-password-submit]', 'Incorrect password');

  await user.click('[data-testid=auth-forgot-password] a');
  await user.see('[data-testid=auth-email-recover-card]', 'Enter the code we just sent');
  await user.click('[data-testid=auth-email-recover-cancel]');
  await user.click('[data-testid=auth-forgot-password] a');

  await user.type('[data-testid=auth-email-recover-code-input]', '000000');
  await user.see('[data-testid=auth-email-recover-error]', 'Invalid code');
  await user.type('[data-testid=auth-email-recover-code-input]', '123456');

  await seeChats(user);
  expect(paramsOf(server, 'auth.checkRecoveryPassword').map(({code}) => code)).toEqual(['000000', '123456']);
  expect(paramsOf(server, 'auth.recoverPassword').map(({code}) => code)).toEqual(['123456']);
});
