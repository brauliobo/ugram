import {passwordCard, seeChats, submitPassword} from './signIn';

it('signs in with the two-step password, shown its hint', async() => {
  const {server, user} = await passwordCard({hint: 'four horses'});
  await user.see('[data-testid=auth-password-card] label', 'four horses');

  await submitPassword(user, 'correct horse');

  await seeChats(user);
  await user.gone('#auth-flow-root');
  expect(server.requestsOf('auth.checkPassword')).toHaveLength(1);
});
