import {boot} from '../app';
import {TelegramServer} from '../../telegramApi/server';
import {addRingtone} from '../../telegramApi/world/extras';

it('updates story notification settings optimistically and deletes a saved ringtone', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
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
});
