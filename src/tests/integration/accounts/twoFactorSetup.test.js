import {openPrivacy, submitFactor} from './security';

it('requires matching passwords and a confirmed recovery address to finish two-step setup', async() => {
  const {server, user} = await openPrivacy();
  await user.click('[data-testid=privacy-row-two-factor]', 'Off');
  await user.click('[data-testid=two-factor-main-set]');
  await submitFactor(user, 'enter-password', 'green hills');
  await submitFactor(user, 're-enter-password', 'green fields');
  await user.see('[data-testid=two-factor-re-enter-password-error]');
  await submitFactor(user, 're-enter-password', 'green hills');
  await submitFactor(user, 'hint', 'landscape');
  await submitFactor(user, 'email', 'alice@example');
  await user.see('[data-testid=two-factor-email-error]');
  expect(server.requestsOf('account.updatePasswordSettings')).toHaveLength(0);
  await submitFactor(user, 'email', 'alice@example.com');
  const {params} = await server.request('account.updatePasswordSettings');
  expect(params.password._).toBe('inputCheckPasswordEmpty');
  expect(params.new_settings).toMatchObject({email: 'alice@example.com', hint: 'landscape'});
  expect(params.new_settings.new_password_hash).toHaveLength(256);
  const code = '[data-testid=two-factor-email-code-input] input';
  await user.type(code, '111111');
  await user.see('[data-testid=two-factor-email-code-error]');
  await user.type(code, '123456');
  await user.see('[data-testid=two-factor-set-return]');
  expect(server.requestsOf('account.confirmPasswordEmail').map(({params}) => params.code)).toEqual(['111111', '123456']);
});
