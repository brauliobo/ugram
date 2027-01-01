import {chatWithBob} from '../chat';
import {dismissToast, openSettings} from '../settings/helpers';

it('moves an account to a free number only after verifying the SMS', async() => {
  const {server, user, alice, bob} = await chatWithBob();
  await openSettings(user);
  await user.click('[data-testid=settings-row-change-phone]');
  await user.type('.popup-change-phone input', bob.phone);
  await user.click('.popup-change-phone .popup-button', 'Next');
  await dismissToast(user, 'already linked');
  await user.type('.popup-change-phone input', '15550100003');
  await user.click('.popup-change-phone .popup-button', 'Next');
  await user.see('.popup-phone-code', 'SMS');
  await user.type('.popup-phone-code input', '00000');
  await user.click('.popup-phone-code .popup-button', 'Confirm');
  await dismissToast(user, 'Invalid code');
  await user.type('.popup-phone-code input', '12345');
  await user.click('.popup-phone-code .popup-button', 'Confirm');
  await user.see('.toast', 'Phone number changed');
  await user.see('[data-testid=settings-profile-phone]', '15550100003');
  expect(server.requestsOf('account.changePhone')).toHaveLength(2);
  expect(alice.phone).toBe('15550100003');
});
