import {passwordCard, seeChats, submitPassword} from './signIn';

it('accepts the right password submitted quickly after a wrong one', async() => {
  const {server, user} = await passwordCard({hint: 'four horses'});
  await user.see('[data-testid=auth-password-card] label', 'four horses');
  await user.see('[data-testid=auth-password-submit]:not([disabled])');
  const hold = server.hold('account.getPassword');

  await submitPassword(user, 'wrong horse');
  await user.see('[data-testid=auth-password-submit]', 'Incorrect password');

  await submitPassword(user, 'correct horse');
  await hold.next();
  hold.release();

  await seeChats(user);
  await user.gone('#auth-flow-root');
  expect(server.requestsOf('auth.checkPassword')).toHaveLength(2);
});
