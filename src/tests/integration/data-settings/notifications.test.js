import {chatWithBob, peerUser} from '../chat';
import {openSettings, toggleCheckbox} from '../settings/helpers';
import {setNotifySettings} from '../../telegramApi/world/chatlist';

it('reviews muted chats and resets notifications including unsaved changes', async() => {
  const {server, user} = await chatWithBob((world, alice, bob) => {
    setNotifySettings(world, alice.id, peerUser(bob), {mute_until: 2147483647}, {notify: false});
  });
  await openSettings(user);
  await user.click('[data-testid="settings-row-notifications"]');
  await user.see('[data-testid="notifications-settings"][data-ready="true"]');
  await server.request('account.getNotifyExceptions');
  await user.see('[data-testid="notify-exception"]', 'Bob');
  await toggleCheckbox(user, '[data-testid="notifications-users-enabled"]', false);
  await user.click('[data-testid="reset-notifications"]');
  await user.click('.popup-confirmation .popup-button', 'Reset');
  await server.request('account.resetNotifySettings');
  await user.see('[data-testid="notifications-other"]', 'No exceptions');
  expect((await user.see('[data-testid="notifications-users-enabled"]')).checked).toBe(true);
});
