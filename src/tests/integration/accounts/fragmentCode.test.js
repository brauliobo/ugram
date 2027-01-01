import {PHONE, choosePhone, loggedOut, seeChats, submitPhone, typeCode} from './signIn';

it('shows the Fragment SMS link when the login code is delivered via Fragment', async() => {
  const {user} = await loggedOut((server, alice) => {
    alice.fragmentSmsUrl = 'https://fragment.com/code/123';
  });
  await choosePhone(user);
  await submitPhone(user, PHONE);

  await user.see('[data-testid=auth-code-card] a[href="https://fragment.com/code/123"]');
  await typeCode(user, '12345');

  await seeChats(user);
  await user.gone('#auth-flow-root');
});
