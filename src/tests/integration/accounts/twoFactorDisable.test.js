import {twoStepPassword} from '../../telegramApi/world/srp';
import {openPrivacy, submitFactor} from './security';

it('rejects the wrong password and asks before removing two-step verification', async() => {
  const {server, user} = await openPrivacy((world, alice) => {
    alice.password = twoStepPassword('green hills', {hint: 'landscape'});
  });
  await user.click('[data-testid=privacy-row-two-factor]', 'On');
  await submitFactor(user, 'enter-password', 'green fields');
  await user.see('[data-testid=two-factor-enter-password-error]');
  expect(server.requestsOf('auth.checkPassword')).toHaveLength(1);
  await submitFactor(user, 'enter-password', 'green hills');
  await user.click('[data-testid=two-factor-main-disable]');
  await user.see('.popup-button', 'Disable');
  expect(server.requestsOf('account.updatePasswordSettings')).toHaveLength(0);
  await user.click('.popup-button', 'Disable');
  const {params} = await server.request('account.updatePasswordSettings');
  expect(params.password._).toBe('inputCheckPasswordSRP');
  expect(params.new_settings.new_password_hash).toHaveLength(0);
  await user.gone('[data-testid=two-factor-main-disable]');
});
