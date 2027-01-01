import {twoStepPassword} from '../../telegramApi/world/srp';
import {openPrivacy, submitFactor} from './security';

it('changes an existing two-step password after checking the current one', async() => {
  const {server, user} = await openPrivacy((world, alice) => {
    alice.password = twoStepPassword('green hills', {email: 'alice@example.com'});
  });
  await user.click('[data-testid=privacy-row-two-factor]', 'On');
  server.failNext('auth.checkPassword', 'FLOOD_WAIT_3600');
  await submitFactor(user, 'enter-password', 'green hills');
  await user.see('[data-testid=two-factor-enter-password-error]', 'Too many attempts');
  await submitFactor(user, 'enter-password', 'green hills');
  await user.click('[data-testid=two-factor-main-change]');
  await submitFactor(user, 'enter-password', 'blue ocean');
  await submitFactor(user, 're-enter-password', 'blue ocean');
  await submitFactor(user, 'hint', 'waves');
  await submitFactor(user, 'email', 'alice@example.com');
  await user.see('[data-testid=two-factor-set-return]');
  const {params} = await server.request('account.updatePasswordSettings');
  expect(params.password._).toBe('inputCheckPasswordSRP');
  expect(params.new_settings.hint).toBe('waves');
  expect(params.new_settings.new_password_hash).toHaveLength(256);
});
