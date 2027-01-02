import {extrasFor} from '../../telegramApi/world/extras';
import {installPush} from '../../fakes/push';
import {installServiceWorker} from '../../fakes/serviceWorker';
import {installMedia} from '../../fakes/media';
import {boot} from '../app';
import {peerUser} from '../chat';
import {seeChatMuted} from '../chatlist/helpers';
import {TelegramServer} from '../../telegramApi/server';
import {setNotifySettings} from '../../telegramApi/world/chatlist';
import {chooseSelectOption, closeActiveLeftTab, closeSettings, openSettings, toggleCheckbox} from './helpers';

function uploadRingtoneInput(fileInput, file) {
  Object.defineProperty(fileInput, 'files', {configurable: true, value: [file]});
  fileInput.dispatchEvent(new Event('change', {bubbles: true}));
}

it('manages web notifications, per-type and per-chat settings, reactions, ringtones and live server updates', async() => {
  installMedia();
  await installPush(installServiceWorker());
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  world.send(bob.id, peerUser(alice), {text: 'Ping'});

  const {user} = await boot({server, accounts: [alice]});

  await openSettings(user);
  await user.click('[data-testid="settings-row-notifications"]');
  await user.see('[data-testid="notifications-settings"][data-ready="true"]');

  // Web notification permission starts default -> enable requests permission & registers push.
  const desktopToggle = await user.see('[data-testid="notifications-desktop"]');
  expect(desktopToggle.disabled).toBe(true);
  await user.click('[data-testid="notifications-enable"]');
  await user.gone('[data-testid="notifications-enable"]');
  expect((await user.see('[data-testid="notifications-desktop"]')).disabled).toBe(false);
  await server.request('account.registerDevice');

  await toggleCheckbox(user, '[data-testid="notifications-push"]', false);
  await server.request('account.unregisterDevice');

  // Sound toggle, sent-message sound and stories settings.
  await toggleCheckbox(user, '[data-testid="notifications-sound-toggle"]', false);
  await toggleCheckbox(user, '[data-testid="notifications-sent-message-sound"]', false);
  await toggleCheckbox(user, '[data-testid="notifications-stories-enabled"]', true);
  await server.request('account.updateNotifySettings', (p) => p.peer._ === 'inputNotifyUsers' && p.settings?.stories_muted === false);

  // Ringtones: built-in No Sound, validation errors, server error, upload, preview, delete (falls back to Default).
  await user.click('[data-testid="ringtone-option-none"]');
  await server.request('account.updateNotifySettings', (p) => p.peer._ === 'inputNotifyUsers' && p.settings?.sound?._ === 'notificationSoundNone');

  const fileInput = await user.see('[data-testid="ringtones-file-input"]');
  uploadRingtoneInput(fileInput, new File([new Uint8Array([1, 2, 3])], 'pic.png', {type: 'image/png'}));
  await user.see('[data-testid="ringtones-error"]', 'Unsupported audio file format');

  uploadRingtoneInput(fileInput, new File([new Uint8Array(310 * 1024)], 'big.mp3', {type: 'audio/mpeg'}));
  await user.see('[data-testid="ringtones-error"]', 'too large');

  server.failNext('account.uploadRingtone', 'RINGTONE_MIME_INVALID');
  uploadRingtoneInput(fileInput, new File([new Uint8Array([1, 2, 3, 4])], 'bad.mp3', {type: 'audio/mpeg'}));
  await server.request('account.uploadRingtone');
  await user.see('[data-testid="ringtones-error"]', 'Unsupported audio file format');

  uploadRingtoneInput(fileInput, new File([new Uint8Array([1, 2, 3, 4])], 'chime.mp3', {type: 'audio/mpeg'}));
  const uploadReq = await server.request('account.uploadRingtone', (p, req) => !req.error);
  expect(uploadReq.params.file_name).toBe('chime.mp3');
  const ringtoneItem = await user.see('[data-testid^="ringtone-item-"]', 'chime');
  const docId = ringtoneItem.dataset.testid.slice('ringtone-item-'.length);
  await server.request('account.updateNotifySettings', (p) => p.peer._ === 'inputNotifyUsers' && p.settings?.sound?._ === 'notificationSoundRingtone');

  await user.click(`[data-testid="ringtone-preview-${docId}"]`);
  await user.click(`[data-testid="ringtone-delete-${docId}"]`);
  await server.request('account.saveRingtone');
  await server.request('account.updateNotifySettings', (p) => p.peer._ === 'inputNotifyUsers' && p.settings?.sound?._ === 'notificationSoundDefault');
  await user.gone(`[data-testid="ringtone-item-${docId}"]`);
  await user.see('[data-testid="ringtone-option-default"][aria-checked="true"]');

  // Pinned messages and contact-joined notifications are disabled by default.
  expect((await user.see('[data-testid="notifications-pinned-messages"]')).checked).toBe(false);
  expect((await user.see('[data-testid="notifications-contact-joined"]')).checked).toBe(false);

  // Reactions & poll votes settings (also ensures prior notify_settings update has settled before editing drafts).
  await chooseSelectOption(user, 'notifications-reactions-messages-from', 'all');
  await toggleCheckbox(user, '[data-testid="notifications-reactions-poll-votes"]', true);
  await toggleCheckbox(user, '[data-testid="notifications-reactions-previews"]', false);
  const reactionsReq = await server.request('account.setReactionsNotifySettings', (p) => p.settings?.messages_notify_from?._ === 'reactionNotificationsFromAll' && p.settings?.poll_votes_notify_from?._ === 'reactionNotificationsFromContacts' && p.settings?.show_previews === false);
  expect(reactionsReq.params.settings.messages_notify_from._).toBe('reactionNotificationsFromAll');
  expect(reactionsReq.params.settings.poll_votes_notify_from._).toBe('reactionNotificationsFromContacts');

  await toggleCheckbox(user, '[data-testid="notifications-users-enabled"]', false);
  await toggleCheckbox(user, '[data-testid="notifications-users-preview"]', true);
  await toggleCheckbox(user, '[data-testid="notifications-pinned-messages"]', true);
  await toggleCheckbox(user, '[data-testid="notifications-contact-joined"]', false);

  // Closing saves pending per-type notification and contact-joined settings.
  await closeActiveLeftTab(user);
  await user.gone('[data-testid="notifications-settings"]');
  await server.request('account.updateNotifySettings', (p) => p.peer._ === 'inputNotifyUsers' && p.settings?.show_previews === true && Number(p.settings?.mute_until) > 0);
  const contactReq = await server.request('account.setContactSignUpNotification');
  expect(contactReq.params.silent).toBe(true);

  // Reopen Notifications and verify settings persisted.
  await user.click('[data-testid="settings-row-notifications"]');
  await user.see('[data-testid="notifications-settings"][data-ready="true"]');
  expect((await user.see('[data-testid="notifications-users-enabled"]')).checked).toBe(false);
  expect((await user.see('[data-testid="notifications-users-preview"]')).checked).toBe(true);
  expect((await user.see('[data-testid="notifications-pinned-messages"]')).checked).toBe(true);
  expect((await user.see('[data-testid="notifications-contact-joined"]')).checked).toBe(false);
  expect((await user.see('[data-testid="notifications-reactions-poll-votes"]')).checked).toBe(true);
  expect((await user.see('[data-testid="notifications-stories-enabled"]')).checked).toBe(true);
  await user.see('[data-testid="ringtone-option-default"][aria-checked="true"]');

  // Server push from another device updates per-type notifications & saved ringtones without reload.
  const remoteGroups = {_: 'peerNotifySettings', pFlags: {}, mute_until: 2147483647, show_previews: false};
  setNotifySettings(world, alice.id, 'notifyChats', remoteGroups);
  await user.see('[data-testid="notifications-chats-enabled"]:not(:checked)');

  const remoteRingtone = world.files.document({
    mimeType: 'audio/ogg',
    bytes: new Uint8Array([5, 6, 7]),
    attributes: [
      {_: 'documentAttributeFilename', file_name: 'remote_bell.ogg'},
      {_: 'documentAttributeAudio', pFlags: {}, duration: 2}
    ]
  });
  extrasFor(world).ringtonesByUser.set(alice.id, [remoteRingtone]);
  world.publish(alice.id, {_: 'updateSavedRingtones'});
  await user.see(`[data-testid="ringtone-item-${remoteRingtone.id}"]`, 'remote_bell');

  await closeActiveLeftTab(user);
  await closeSettings(user);

  // Unmute Bob (per-chat exception overriding muted private chats), then mute Bob again via PopupMute.
  await seeChatMuted(server, 'Bob');
  await user.contextMenu('.chatlist-chat', 'Bob');
  await user.click('.btn-menu.active .btn-menu-item', 'Unmute');
  const peerUnmuteReq = await server.request('account.updateNotifySettings', (p) => p.peer?._ === 'inputNotifyPeer' && p.peer.peer?.user_id === bob.id && p.settings?.mute_until === 0);
  expect(peerUnmuteReq.params.settings.mute_until).toBe(0);
  await seeChatMuted(server, 'Bob', false);

  await user.contextMenu('.chatlist-chat', 'Bob');
  await user.click('.btn-menu.active .btn-menu-item', 'Mute');
  await user.click('[data-testid="mute-confirm"]');
  const peerMuteReq = await server.request('account.updateNotifySettings', (p) => p.peer?._ === 'inputNotifyPeer' && p.peer.peer?.user_id === bob.id && Number(p.settings?.mute_until) > 0);
  expect(peerMuteReq.params.settings.mute_until).toBeGreaterThan(0);
  await seeChatMuted(server, 'Bob');
});
