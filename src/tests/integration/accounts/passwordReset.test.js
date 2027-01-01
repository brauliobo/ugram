import {passwordCard, paramsOf, submitPassword} from './signIn';

async function confirmReset(user) {
  await user.click('[data-testid=auth-forgot-password] a');
  await user.see('.popup-confirmation', 'you didn\'t provide a recovery email');
  await user.click('.popup-confirmation button', 'Reset Account');
  await user.gone('.popup-confirmation', 'you didn\'t provide a recovery email');
  await user.see('.popup-confirmation', 'all your messages and chats will be deleted');
  await user.click('.popup-confirmation button', 'Reset Account');
}

it('resets an account whose password is lost and has no recovery email', async() => {
  const {server, user} = await passwordCard();
  await submitPassword(user, 'wrong horse');
  await user.see('[data-testid=auth-password-submit]', 'Incorrect password');

  server.failNext('account.deleteAccount', '2FA_CONFIRM_WAIT_604800');
  await confirmReset(user);
  await user.see('.popup-confirmation', 'we will delete it in 1 week');
  await user.click('.popup-confirmation button', 'OK');
  await user.gone('.popup-confirmation');

  await confirmReset(user);

  await user.see('[data-testid=auth-sign-in]');
  expect(paramsOf(server, 'account.deleteAccount').map(({reason}) => reason)).toEqual(['Forgot password', 'Forgot password']);
});
