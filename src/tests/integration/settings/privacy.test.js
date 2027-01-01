import {makePng} from '../../telegramApi/world/mediaBytes';
import {boot} from '../app';
import {TelegramServer} from '../../telegramApi/server';
import {settingsState} from '../../telegramApi/world/settings';
import {closeActiveLeftTab, closeSettings, expectErrorToast, openSettings, provideNextFile, toggleCheckbox} from './helpers';

it('enforces premium locks, preserves paid-message and gift settings when hiding read time, sets privacy with exceptions and syncs updates', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  world.addContact(alice, bob);
  world.addContact(bob, alice);

  const state = settingsState(world, alice.id);
  state.contentSettings = {_: 'account.contentSettings', pFlags: {sensitive_can_change: true}};
  world.account(alice.id).globalPrivacy = {
    _: 'globalPrivacySettings',
    pFlags: {display_gifts_button: true},
    noncontact_peers_paid_stars: 250,
    disallowed_gifts: {
      _: 'disallowedGiftsSettings',
      pFlags: {disallow_unique_stargifts: true}
    }
  };

  const {user} = await boot({server, accounts: [alice]});

  await openSettings(user);
  const blocked = server.hold('contacts.getBlocked');
  await user.click('[data-testid="settings-row-privacy"]');
  await blocked.next();
  try {
    await user.see('[data-testid="privacy-row-passcode"][tabindex="0"]');
    await user.see('[data-testid="privacy-row-last-seen"]', 'Everybody');
  } finally {
    blocked.release();
  }
  await user.see('[data-testid="privacy-and-security-settings"][aria-busy="false"]');
  await user.see('[data-testid="privacy-row-last-seen"]', 'Everybody');

  // Non-Premium: Voice Messages shows lock icons, Premium caption link and blocks changes.
  await user.click('[data-testid="privacy-row-voice-messages"]');
  await user.see('[data-testid="privacy-tab-voices"][data-ready="true"]');
  await user.see('[data-testid="privacy-option-voice-messages-1"] .is-locked');
  await user.see('[data-testid="privacy-option-voice-messages-1"] .radio-field-lock');
  await user.see('[data-testid="privacy-tab-voices"]', 'What is Telegram Premium?');
  await user.click('[data-testid="privacy-option-voice-messages-1"]');
  await expectErrorToast(user);
  expect(server.requestsOf('account.setPrivacy')).toHaveLength(0);
  await closeActiveLeftTab(user);
  await user.gone('[data-testid="privacy-tab-voices"]');

  // Non-Premium: Messages shows locks and blocks Paid / Contacts & Premium.
  await user.click('[data-testid="privacy-row-messages"]');
  await user.see('[data-testid="privacy-tab-messages"][data-ready="true"]');
  await user.see('[data-testid="privacy-messages-option-contacts-premium"] .ds-icon');
  await user.see('[data-testid="privacy-messages-option-paid"] .ds-icon');
  await user.see('[data-testid="privacy-tab-messages"]', 'What is Telegram Premium?');
  await user.click('[data-testid="privacy-messages-option-contacts-premium"]');
  await expectErrorToast(user);
  await closeActiveLeftTab(user);
  await user.gone('[data-testid="privacy-tab-messages"]');

  // Non-Premium: Gifts toggles refuse non-Premium changes.
  await user.click('[data-testid="privacy-row-gifts"]');
  await user.see('[data-testid="privacy-tab-gifts"][data-ready="true"]');
  await toggleCheckbox(user, '[data-testid="privacy-gifts-type-disallow_unique_stargifts"] input', true);
  await expectErrorToast(user);
  await closeActiveLeftTab(user);
  await user.gone('[data-testid="privacy-tab-gifts"]');

  // Upgrade Alice to Premium via server updateUser push without reloading.
  alice.premium = true;
  world.publish(alice.id, {_: 'updateUser', user_id: alice.id});
  await user.see('[data-testid="privacy-new-chats-section"]');
  await user.see('[data-testid="privacy-row-voice-messages"] .tgico-star:not(.hide)');

  // Last Seen: set Contacts, add Never Share exception for Bob, toggle Hide Read Time.
  await user.click('[data-testid="privacy-row-last-seen"]');
  await user.see('[data-testid="privacy-tab-last-seen"][data-ready="true"]');
  await user.click('[data-testid="privacy-option-last-seen-1"]');
  await user.click('[data-testid="privacy-exception-last-seen-disallow"]');
  await user.see('[data-testid="add-members-tab"]');
  await user.click('[data-testid="add-members-tab"] .peer-selector-row', 'Bob');
  await user.click('[data-testid="add-members-next"]');
  await user.see('[data-testid="privacy-tab-last-seen"]');
  await toggleCheckbox(user, '[data-testid="privacy-last-seen-hide-read-time"] input', true);
  await closeActiveLeftTab(user);

  const lastSeenReq = await server.request('account.setPrivacy', (p) => p.key._ === 'inputPrivacyKeyStatusTimestamp');
  await server.request('contacts.getStatuses');
  expect(lastSeenReq.params.rules.map((r) => r._)).toEqual(['inputPrivacyValueAllowContacts', 'inputPrivacyValueDisallowUsers']);
  const hideReadReq = await server.request('account.setGlobalPrivacySettings', (p) => !!p.settings?.pFlags?.hide_read_marks);
  expect(String(hideReadReq.params.settings.noncontact_peers_paid_stars)).toBe('250');
  expect(hideReadReq.params.settings.pFlags.display_gifts_button).toBe(true);
  expect(hideReadReq.params.settings.disallowed_gifts?.pFlags?.disallow_unique_stargifts).toBe(true);
  await user.see('[data-testid="privacy-row-last-seen"]', 'My Contacts (-1)');

  // Messages (Paid): keeps 250 Stars, change price, add Remove Fee exception, save.
  await user.click('[data-testid="privacy-row-messages"]');
  await user.see('[data-testid="privacy-tab-messages"][data-ready="true"]');
  await user.see('[data-testid="privacy-messages-option-paid"][aria-checked="true"]');
  await user.see('[data-testid="privacy-messages-stars-value"]', '250');
  const range = await user.see('[data-testid="privacy-messages-stars-input"]');
  range.value = '50';
  range.dispatchEvent(new Event('input', {bubbles: true}));
  await user.click('[data-testid="privacy-messages-open-exceptions"]');
  await user.see('[data-testid="add-members-tab"]');
  await user.click('[data-testid="add-members-tab"] .peer-selector-row', 'Bob');
  await user.click('[data-testid="add-members-next"]');
  await user.click('[data-testid="privacy-messages-save"]');

  const paidReq = await server.request('account.setGlobalPrivacySettings', (p) => Number(p.settings?.noncontact_peers_paid_stars) > 250);
  expect(paidReq.params.settings.pFlags.hide_read_marks).toBe(true);
  const msgPrivacyReq = await server.request('account.setPrivacy', (p) => p.key._ === 'inputPrivacyKeyNoPaidMessages');
  expect(msgPrivacyReq.params.rules.some((r) => r._ === 'inputPrivacyValueAllowUsers')).toBe(true);
  await user.see('[data-testid="privacy-row-messages"]', 'Paid');

  // Profile Photo: set Contacts, upload fallback photo, then remove fallback photo.
  await user.click('[data-testid="privacy-row-profile-photo"]');
  await user.see('[data-testid="privacy-tab-profilePhoto"][data-ready="true"]');
  await user.click('[data-testid="privacy-option-profile-photo-1"]');
  const cleanupFile = provideNextFile(new File([makePng()], 'fallback.png', {type: 'image/png'}));
  try {
    await user.click('[data-testid="privacy-public-photo-set"]');
    await user.click('.media-editor__finish-button:not([disabled])');
    await user.gone('.media-editor__overlay');
  } finally {
    cleanupFile();
  }
  const uploadFallbackReq = await server.request('photos.uploadProfilePhoto', (p) => !!p.pFlags?.fallback);
  expect(uploadFallbackReq.params.pFlags.fallback).toBe(true);
  await user.see('[data-testid="privacy-public-photo-remove"]');
  await user.click('[data-testid="privacy-public-photo-remove"]');
  await user.click('.popup-buttons .popup-button.danger');
  const clearFallbackReq = await server.request('photos.updateProfilePhoto', (p) => p.id?._ === 'inputPhotoEmpty' && !!p.pFlags?.fallback);
  expect(clearFallbackReq.params.pFlags.fallback).toBe(true);
  await user.gone('[data-testid="privacy-public-photo-remove"]');
  await closeActiveLeftTab(user);
  await user.see('[data-testid="privacy-row-profile-photo"]', 'My Contacts');

  // Archive & mute non-contacts + Sensitive content + server updatePrivacy push.
  await toggleCheckbox(user, '[data-testid="privacy-new-chats-toggle"] input', true);
  await toggleCheckbox(user, '[data-testid="privacy-sensitive-toggle"] input', true);
  const contentReq = await server.request('account.setContentSettings');
  expect(contentReq.params.pFlags.sensitive_enabled).toBe(true);

  const aboutRules = [{_: 'privacyValueDisallowAll'}];
  settingsState(world, alice.id).privacy.set('privacyKeyAbout', aboutRules);
  world.publish(alice.id, {_: 'updatePrivacy', key: {_: 'privacyKeyAbout'}, rules: aboutRules});
  await user.see('[data-testid="privacy-row-about"]', 'Nobody');

  await closeActiveLeftTab(user);
  const archiveReq = await server.request('account.setGlobalPrivacySettings', (p) => !!p.settings?.pFlags?.archive_and_mute_new_noncontact_peers);
  expect(archiveReq.params.settings.pFlags.archive_and_mute_new_noncontact_peers).toBe(true);
  await closeSettings(user);
});
