import {boot} from '../app';
import {TelegramServer} from '../../telegramApi/server';
import {addRingtone} from '../../telegramApi/world/extras';

it('updates story settings, deletes a saved ringtone, and rolls back an uncached peer mute on failure', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const carol = server.world.addUser({firstName: 'Carol', username: 'carol', phone: '15550100003'});
  const ringtone = addRingtone(server.world, alice.id, {name: 'Chime.ogg', duration: 2});
  const {user} = await boot({server, accounts: [alice]});

  await user.click('[data-navigation-id="settings"]');
  await user.click('[data-testid="settings-row-notifications"]');
  await user.see('[data-testid="notifications-settings"][data-ready="true"]');
  await user.see(`[data-testid="ringtone-item-${ringtone.id}"]`, 'Chime');

  await user.see('[data-testid="notifications-stories-important"]');
  const storiesToggle = await user.see('[data-testid="notifications-stories-enabled"]');
  storiesToggle.click();
  await user.gone('[data-testid="notifications-stories-important"]');

  const notifyUpdate = await server.request('account.updateNotifySettings');
  expect(notifyUpdate.params.peer._).toBe('inputNotifyUsers');
  expect(notifyUpdate.params.settings.stories_muted).toBe(false);

  await user.click(`[data-testid="ringtone-delete-${ringtone.id}"]`);
  await user.gone(`[data-testid="ringtone-item-${ringtone.id}"]`);

  const saveRingtone = await server.request('account.saveRingtone');
  expect(String(saveRingtone.params.id.id)).toBe(String(ringtone.id));
  expect(saveRingtone.params.unsave).toBe(true);

  // Return to Chats rail tab, then open an uncached peer with users.getFullUser held.
  await user.click('[data-navigation-id="chats"]');
  await user.gone('[data-testid="notifications-settings"]');

  const fullHold = server.hold('users.getFullUser', ({id}) => id?.user_id === carol.id);
  await user.type('.sidebar-header .input-search-input', 'carol');
  await user.click('.chatlist-chat', 'Carol');
  await user.see('.topbar .peer-title', 'Carol');

  await user.click('.chat.active .topbar .chat-utils > .btn-menu-toggle:last-child');
  await user.click('.btn-menu.active .btn-menu-item', 'Mute');
  await user.see('[data-testid="mute-popup"]');

  server.failNext('account.updateNotifySettings', 'SETTINGS_INVALID');
  await user.click('[data-testid="mute-confirm"]');

  const failedUpdate = await server.request(
    'account.updateNotifySettings',
    ({peer}) => peer?._ === 'inputNotifyPeer' && peer.peer?.user_id === carol.id
  );
  expect(failedUpdate.params.peer._).toBe('inputNotifyPeer');
  fullHold.release();

  await user.click('[data-testid="mute-popup"] button:not([disabled])', 'Cancel');
  await user.gone('[data-testid="mute-popup"]');
  await user.click('.chat.active .topbar .chat-utils > .btn-menu-toggle:last-child');
  await user.see('.btn-menu.active .btn-menu-item', 'Mute');
});
