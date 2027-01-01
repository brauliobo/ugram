import {chatWithBob} from '../chat';

it('keeps login email setup open through a refused address, wrong code and expired challenge', async() => {
  const {server, user, alice} = await chatWithBob((world) => {
    world.promoSuggestions = ['SETUP_LOGIN_EMAIL'];
  });
  const email = '[data-testid=email-setup-email]';
  const code = '[data-testid=email-setup-code]';
  const submit = async(field, value) => {
    await user.type(field, value);
    await user.click('[data-testid=email-setup-submit]:not([disabled])');
  };
  server.failNext('account.sendVerifyEmailCode', 'EMAIL_NOT_ALLOWED');
  await submit(email, 'unavailable@example.com');
  await user.see('[data-testid=email-setup-error]', 'this email is not allowed');
  await submit(email, 'alice@example.com');
  await submit(code, '000000');
  await user.see('[data-testid=email-setup-error]', 'Wrong code');
  server.failNext('account.verifyEmail', 'EMAIL_VERIFY_EXPIRED');
  await submit(code, '123456');
  await user.see(email);
  expect(alice.loginEmail).toBeUndefined();
  await submit(email, 'alice@example.com');
  await submit(code, '123456');
  await user.see('.toast', 'Email added successfully');
  await user.gone('[data-testid=email-setup-popup]');
  expect(alice.loginEmail.pattern).toBe('alice@example.com');
});
