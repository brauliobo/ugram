import {chatWithBob} from '../chat';
import {chooseSelectOption, openSettings} from '../settings/helpers';

it('changes when an inactive account is deleted independently of session expiration', async() => {
  const {server, user} = await chatWithBob();
  await openSettings(user);
  await user.click('[data-testid=settings-row-privacy]');
  await user.see('[data-testid=account-inactivity][data-value="730"]', '2 years');
  await chooseSelectOption(user, 'account-inactivity', '182');
  expect((await server.request('account.setAccountTTL')).params.ttl.days).toBe(182);
  await user.see('[data-testid=account-inactivity][data-value="182"]', '6 months');
});
