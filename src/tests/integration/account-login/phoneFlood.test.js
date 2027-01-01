import {chatWithBob} from '../chat';
import {dismissToast, openSettings} from '../settings/helpers';

it('keeps the phone change form open and respects the server retry interval', async() => {
  const {server, user} = await chatWithBob();
  server.failNext('account.sendChangePhoneCode', 'FLOOD_WAIT_60');
  await openSettings(user);
  await user.click('[data-testid=settings-row-change-phone]');
  await user.type('.popup-change-phone input', '15550100003');
  await user.click('.popup-change-phone .popup-button', 'Next');
  await dismissToast(user, 'Try again in 60 seconds');
  await user.click('.popup-change-phone .popup-button', 'Next');
  await user.see('.toast', 'Try again in');
  expect(server.requestsOf('account.sendChangePhoneCode')).toHaveLength(1);
});
