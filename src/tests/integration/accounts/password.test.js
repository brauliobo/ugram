import {passwordCard, seeChats, submitPassword} from './signIn';

it('signs in with the two-step password, shown its hint and toggling visibility', async() => {
  const {server, user} = await passwordCard({hint: 'four horses'});
  await user.see('[data-testid=auth-password-card] label', 'four horses');

  await user.see('[data-testid=auth-password-input][type=password]');
  await user.click('[data-testid=auth-password-visibility]');
  await user.see('[data-testid=auth-password-input][type=text]');
  await user.click('[data-testid=auth-password-visibility]');
  await user.see('[data-testid=auth-password-input][type=password]');

  await submitPassword(user, 'correct horse');

  await seeChats(user);
  await user.gone('#auth-flow-root');
  expect(server.requestsOf('auth.checkPassword')).toHaveLength(1);
});
