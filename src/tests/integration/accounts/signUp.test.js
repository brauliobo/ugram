import {choosePhone, loggedOut, paramsOf, submitPhone, typeCode} from './signIn';

it('signs up a new number, after a missing name and a refused one, into an empty chat list', async() => {
  const {server, user} = await loggedOut();
  await choosePhone(user);
  await submitPhone(user, '+1 555 010 0009');
  await typeCode(user, '12345');
  await user.see('[data-testid=auth-sign-up-title]', 'Your Name');

  await user.click('[data-testid=auth-sign-up-submit]');
  await user.see('[data-testid=auth-sign-up-first-name][aria-invalid=true]');

  await user.type('[data-testid=auth-sign-up-first-name]', 'Carol');
  await user.type('[data-testid=auth-sign-up-last-name]', 'Smith');
  await user.see('[data-testid=auth-sign-up-title]', 'Carol Smith');
  server.failNext('auth.signUp', 'FIRSTNAME_INVALID');
  await user.click('[data-testid=auth-sign-up-submit]');
  await user.see('[data-testid=auth-sign-up-submit]', 'Invalid first name');

  await user.type('[data-testid=auth-sign-up-first-name]', 'Caroline');
  await user.click('[data-testid=auth-sign-up-submit]', 'Start Messaging');

  await server.request('messages.getDialogs');
  await user.gone('#auth-flow-root');
  await user.see('#page-chats .chatlist');
  await user.gone('.chatlist-chat');
  expect(paramsOf(server, 'auth.signUp').map((params) => params.first_name)).toEqual(['Carol', 'Caroline']);
  expect([...server.world.users.values()].map((user) => user.phone)).toContain('15550100009');
});
