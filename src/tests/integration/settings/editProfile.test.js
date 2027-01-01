import {boot} from '../app';
import {peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {settingsState} from '../../telegramApi/world/settings';
import {openSettings, closeSettings, chooseSelectOption, expectErrorToast} from './helpers';

function provideNextFile(file) {
  let done = false;
  const observer = new MutationObserver(() => {
    if(done) return;
    const input = document.querySelector('body > input[type="file"]');
    if(!input) return;
    done = true;
    observer.disconnect();
    Object.defineProperty(input, 'files', {configurable: true, value: [file]});
    queueMicrotask(() => input.dispatchEvent(new Event('change', {bubbles: true})));
  });
  observer.observe(document.body, {childList: true});
  return () => observer.disconnect();
}

it('edits profile name, bio, username, usernames, photo, birthday and personal channel, then deletes photo and syncs updates', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({
    firstName: 'Alice',
    lastName: 'Wonder',
    username: 'alice_orig',
    phone: '15550100001'
  });
  alice.usernames = [
    {_: 'username', pFlags: {editable: true, active: true}, username: 'alice_orig'},
    {_: 'username', pFlags: {active: true}, username: 'wonder_alt'},
    {_: 'username', pFlags: {}, username: 'ugram_notes'}
  ];
  const bob = world.addUser({firstName: 'Bob', username: 'taken_bob', phone: '15550100002'});
  world.send(bob.id, peerUser(alice), {
    text: 'Check @alice_new',
    entities: [{_: 'messageEntityMention', offset: 6, length: 10}]
  });
  world.addChannel({title: 'Alice Notes', creator: alice, username: 'alice_notes_ch'});
  settingsState(world, alice.id).about = 'Initial bio';

  const {user} = await boot({server, accounts: [alice]});

  await openSettings(user);
  await user.see('[data-testid="settings-profile-name"]', 'Alice Wonder');
  await user.see('[data-testid="settings-profile-username"]', '@alice_orig');
  await user.see('[data-testid="settings-profile-about"]', 'Initial bio');

  await user.click('[data-testid="settings-profile-edit"]');
  await user.see('[data-testid="edit-profile-tab"][data-ready="true"]');
  await user.gone('[data-testid="edit-profile-save"]');

  // Username validation: local invalid, server taken, server error, available.
  await user.type('[data-testid="edit-profile-username"]', 'ab');
  await user.see('[data-testid="edit-profile-username-status"]');

  await user.type('[data-testid="edit-profile-username"]', 'taken_bob');
  const takenInput = await user.see('[data-testid="edit-profile-username"]');
  takenInput.dispatchEvent(new FocusEvent('blur'));
  await server.request('account.checkUsername', (p) => p.username === 'taken_bob');
  await user.see('[data-testid="edit-profile-username-status"]', 'taken');

  server.failNext('account.checkUsername', 'USERNAME_INVALID');
  await user.type('[data-testid="edit-profile-username"]', 'bad_name');
  takenInput.dispatchEvent(new FocusEvent('blur'));
  await server.request('account.checkUsername', (p) => p.username === 'bad_name');
  await user.see('[data-testid="edit-profile-username-status"]');

  await user.type('[data-testid="edit-profile-username"]', 'alice_new');
  takenInput.dispatchEvent(new FocusEvent('blur'));
  await server.request('account.checkUsername', (p) => p.username === 'alice_new');
  await user.see('[data-testid="edit-profile-username-status"]', 'available');

  // Collectible usernames: toggle inactive active, then reorder up.
  await user.click('[data-testid="edit-profile-username-ugram_notes"]');
  await user.click('.popup-buttons .popup-button:not(.is-cancel)');
  const toggleReq = await server.request('account.toggleUsername');
  expect(toggleReq.params.username).toBe('ugram_notes');

  await user.click('[data-testid="edit-profile-username-up-ugram_notes"]');
  const reorderReq = await server.request('account.reorderUsernames');
  expect(reorderReq.params.order).toEqual(['alice_orig', 'ugram_notes', 'wonder_alt']);

  // Birthday popup.
  await user.click('[data-testid="edit-profile-birthday"]');
  await user.see('[data-testid="birthday-popup"]');
  await user.type('[data-testid="birthday-popup-day"]', '15');
  await chooseSelectOption(user, 'birthday-popup-month', '6');
  const birthdaySubmit = await user.see('[data-testid="birthday-popup"] button[type="submit"]:not([disabled])');
  birthdaySubmit.click();
  const birthdayReq = await server.request('account.updateBirthday');
  expect(birthdayReq.params.birthday).toMatchObject({day: 15, month: 6});
  await user.gone('[data-testid="edit-profile-birthday"]');

  // Personal channel picker.
  await user.click('[data-testid="edit-profile-personal-channel"]');
  await server.request('channels.getAdminedPublicChannels');
  await user.click('.popup .chatlist-chat', 'Alice Notes');
  await user.see('[data-testid="edit-profile-personal-channel"]', 'Alice Notes');

  // Name and bio + dirty-state save + server errors.
  await user.type('[data-testid="edit-profile-first-name"]', 'Alicia');
  await user.type('[data-testid="edit-profile-last-name"]', 'Lovelace');
  await user.type('[data-testid="edit-profile-bio"]', 'Analytical notes');
  await user.see('[data-testid="edit-profile-save"]');

  server.failNext('account.updateProfile', 'ABOUT_TOO_LONG');
  await user.click('[data-testid="edit-profile-save"]');
  await expectErrorToast(user);
  await user.see('[data-testid="edit-profile-tab"]');

  server.failNext('account.updateProfile', 'FIRSTNAME_INVALID');
  await user.click('[data-testid="edit-profile-save"]');
  await expectErrorToast(user);

  // Avatar upload through media editor.
  const cleanupFile = provideNextFile(new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'avatar.png', {type: 'image/png'}));
  try {
    await user.click('[data-testid="edit-profile-avatar"]');
    await user.click('.media-editor__finish-button:not([disabled])');
    await user.gone('.media-editor__overlay');
  } finally {
    cleanupFile();
  }

  await user.click('[data-testid="edit-profile-save"]');
  await server.request('upload.saveFilePart');
  await server.request('photos.uploadProfilePhoto');
  const profileReq = await server.request('account.updateProfile', (p, req) => p.first_name === 'Alicia' && !req.error);
  expect(profileReq.params).toMatchObject({first_name: 'Alicia', last_name: 'Lovelace', about: 'Analytical notes'});
  expect((await server.request('account.updateUsername')).params.username).toBe('alice_new');
  expect((await server.request('account.updatePersonalChannel')).params.channel._).toBe('inputChannel');

  // Profile overview reflects saved edits.
  await user.see('[data-testid="settings-profile-name"]', 'Alicia Lovelace');
  await user.see('[data-testid="settings-profile-username"]', '@alice_new');
  await user.see('[data-testid="settings-profile-about"]', 'Analytical notes');
  await closeSettings(user);

  // Open own profile photo viewer via @username mention and delete the uploaded photo.
  await user.click('.chatlist-chat', 'Bob');
  await user.click('.bubble .translatable-message a.mention', '@alice_new');
  await user.see('[data-testid="peer-profile"]');
  await user.click('[data-testid="peer-profile"] .profile-avatar-button');
  await user.see('[data-testid="profile-detail-viewer"]');
  await user.see('[data-testid="profile-detail-viewer-download"]');
  await user.click('[data-testid="profile-detail-viewer-delete"]');
  await user.click('.popup-buttons .popup-button.danger');
  const deleteReq = await server.request('photos.deletePhotos');
  expect(deleteReq.params.id.length).toBe(1);
  await user.gone('[data-testid="profile-detail-viewer"]');

  // Server push updateUserName updates profile without reload.
  world.users.get(alice.id).firstName = 'AliceRemote';
  world.users.get(alice.id).lastName = 'Synced';
  world.publish(alice.id, {
    _: 'updateUserName',
    user_id: alice.id,
    first_name: 'AliceRemote',
    last_name: 'Synced',
    usernames: [{_: 'username', pFlags: {editable: true, active: true}, username: 'alice_new'}]
  });
  await user.see('[data-testid="peer-profile"] .profile-name', 'AliceRemote Synced');
});
