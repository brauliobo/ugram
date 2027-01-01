import {passwordCard, seeChats, submitPassword} from './signIn';

it('reports a flood wait on password check without blaming the password, then signs in', async() => {
  const {server, user} = await passwordCard({hint: 'four horses'});
  await user.see('[data-testid=auth-password-card] label', 'four horses');
  await user.see('[data-testid=auth-password-submit]:not([disabled])');

  server.failNext('auth.checkPassword', 'FLOOD_WAIT_3600');
  await submitPassword(user, 'correct horse');
  await user.see('[data-testid=auth-password-submit]', 'Too many attempts');
  await user.gone('[data-testid=auth-password-input].error');

  await submitPassword(user, 'correct horse');
  await seeChats(user);
  await user.gone('#auth-flow-root');
  expect(server.requestsOf('auth.checkPassword')).toHaveLength(2);
});
