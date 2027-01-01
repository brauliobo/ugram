import {passwordCard, submitPassword} from '../accounts/signIn';
import {DH_PRIME} from '../../telegramApi/world/callConstants';

it('sends nothing made from the password when the server asks for it over an unsafe prime', async() => {
  const {server, user} = await passwordCard({prime: DH_PRIME + 6n});
  await submitPassword(user, 'correct horse');
  await user.see('[data-testid=auth-password-submit]', 'An error occurred');
  expect(server.requestsOf('auth.checkPassword')).toHaveLength(0);
});
