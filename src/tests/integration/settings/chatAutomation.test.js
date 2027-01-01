import '../browser';
import {boot} from '../app';
import {peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {settingsState} from '../../telegramApi/world/settings';
import {closeActiveLeftTab, closeSettings, dismissToast, expectErrorToast, openSettings, toggleCheckbox} from './helpers';

it('connects a chatbot, configures chats and rights, survives unrelated syncs, controls the chat plate, reviews login and terminates the session', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  alice.premium = true;
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const carol = world.addUser({firstName: 'Carol', phone: '15550100003'});
  world.addContact(alice, bob);
  const helperBot = world.addUser({firstName: 'Helper Bot', username: 'helper_bot', bot: true});
  const bizBot = world.addUser({firstName: 'Biz Bot', username: 'biz_bot', bot: true});
  bizBot.botBusiness = true;

  world.send(bob.id, peerUser(alice), {text: 'Hello Bob'});
  world.send(carol.id, peerUser(alice), {text: 'Hello Carol'});

  const {user} = await boot({server, accounts: [alice]});

  await openSettings(user);
  await user.click('[data-testid="settings-row-business"]');
  await user.click('[data-testid="business-row-chatbots"]');
  await user.see('[data-testid="chat-automation-tab"]');

  // Searching a non-business bot reports unsupported; searching a business bot lets the user add it.
  await user.type('[data-testid="chat-automation-bot-input"]', 'helper_bot');
  await server.request('contacts.resolveUsername', (p) => p.username === 'helper_bot');
  await user.see('[data-testid="chat-automation-search-empty"]');

  await user.type('[data-testid="chat-automation-bot-input"]', 'biz_bot');
  await server.request('contacts.resolveUsername', (p) => p.username === 'biz_bot');
  await user.see('[data-testid="chat-automation-bot-row"]', 'Biz Bot');
  await user.click('[data-testid="chat-automation-add-bot"]');
  await user.see('[data-testid="chat-automation-bot-dialog"]');
  await user.see('[data-testid="chat-automation-permissions"]');

  // Verify "All except" exclusion picker works first, then switch to "Only selected chats" with Bob + Contacts and Carol excluded.
  await user.click('[data-testid="chat-automation-excluded-chats"] .ds-row');
  await user.see('[data-testid="add-members-tab"]');
  await user.click('[data-testid="add-members-tab"] .peer-selector-row', 'Carol');
  await user.click('[data-testid="add-members-next"]');
  await user.gone('[data-testid="add-members-tab"]');
  await user.see('[data-testid="chat-automation-excluded-chats"]', '1 user');

  const accessRadios = document.querySelectorAll('[data-testid="chat-automation-access"] input[type="radio"]');
  accessRadios[1].click();

  await user.click('[data-testid="chat-automation-included-chats"] .ds-row');
  await user.see('[data-testid="add-members-tab"]');
  await user.click('[data-testid="add-members-tab"] .peer-selector-row', 'Bob');
  await user.click('[data-testid="peer-selector-extra-contacts"]');
  await user.click('[data-testid="add-members-next"]');
  await user.gone('[data-testid="add-members-tab"]');
  await user.see('[data-testid="chat-automation-included-chats"]', 'Contacts');

  await user.click('[data-testid="chat-automation-excluded-chats"] .ds-row');
  await user.see('[data-testid="add-members-tab"]');
  await user.click('[data-testid="add-members-tab"] .peer-selector-row', 'Carol');
  await user.click('[data-testid="add-members-next"]');
  await user.gone('[data-testid="add-members-tab"]');
  await user.see('[data-testid="chat-automation-excluded-chats"]', '1 user');

  // Toggle message group off and back on + username/gifts permissions (verifying confirmation warning cancel & accept).
  await user.click('[data-testid="chat-automation-permission-group-messages"] button[role="switch"][aria-checked="true"]:not([disabled])');
  await user.see('[data-testid="chat-automation-permission-group-messages"] button[role="switch"][aria-checked="false"]');
  await user.click('[data-testid="chat-automation-permission-group-messages"] button[role="switch"][aria-checked="false"]:not([disabled])');
  await user.see('[data-testid="chat-automation-permission-group-messages"] button[role="switch"][aria-checked="true"]');

  await user.click('[data-testid="chat-automation-permission-editUsername"] button[role="switch"]:not([disabled])');
  await user.click('.popup-buttons .popup-button', 'Proceed');
  await user.gone('.popup-confirmation');
  await user.see('[data-testid="chat-automation-permission-editUsername"] button[role="switch"][aria-checked="true"]:not([disabled])');

  await user.click('[data-testid="chat-automation-permission-group-gifts"] button[role="switch"]:not([disabled])');
  await user.click('.popup-buttons .popup-button', 'Cancel');
  await user.gone('.popup-confirmation');
  await user.see('[data-testid="chat-automation-permission-group-gifts"] button[role="switch"][aria-checked="false"]:not([disabled])');
  await user.see('[data-testid="chat-automation-permission-viewGifts"] button[role="switch"][aria-checked="false"]:not([disabled])');

  await user.click('[data-testid="chat-automation-permission-group-gifts"] button[role="switch"]:not([disabled])');
  await user.click('.popup-buttons .popup-button', 'Proceed');
  await user.gone('.popup-confirmation');
  await user.see('[data-testid="chat-automation-permission-viewGifts"] button[role="switch"][aria-checked="true"]:not([disabled])');

  // Server error surfaces a toast without losing edits, then retry saves cleanly.
  server.failNext('account.updateConnectedBot', 'BOT_BUSINESS_MISSING');
  await user.click('[data-testid="chat-automation-save"]');
  await server.request('account.updateConnectedBot');
  await expectErrorToast(user);

  await user.click('[data-testid="chat-automation-save"]');
  const connectReq = await server.request('account.updateConnectedBot', (_p, req) => !req.error);
  expect(connectReq.params.bot.user_id).toBe(bizBot.id);
  expect(connectReq.params.recipients.pFlags.exclude_selected).toBeUndefined();
  expect(connectReq.params.recipients.pFlags.contacts).toBe(true);
  expect(connectReq.params.recipients.users.map((u) => u.user_id)).toEqual([bob.id]);
  expect(connectReq.params.recipients.exclude_users.map((u) => u.user_id)).toEqual([carol.id]);
  expect(connectReq.params.rights.pFlags.edit_username).toBe(true);
  expect(connectReq.params.rights.pFlags.view_gifts).toBe(true);

  await dismissToast(user);
  await user.gone('[data-testid="chat-automation-tab"]');

  // Unrelated settings syncing from another device must preserve bot permissions and recipients.
  const remoteAboutPrivacy = [{_: 'privacyValueDisallowAll'}];
  settingsState(world, alice.id).privacy.set('privacyKeyAbout', remoteAboutPrivacy);
  world.publish(alice.id, {_: 'updatePrivacy', key: {_: 'privacyKeyAbout'}, rules: remoteAboutPrivacy});
  world.publish(alice.id, {
    _: 'updateNotifySettings',
    peer: {_: 'notifyUsers'},
    notify_settings: {_: 'peerNotifySettings', pFlags: {}, show_previews: true, silent: false, mute_until: 0}
  });

  await user.click('[data-testid="business-row-chatbots"]');
  await user.see('[data-testid="chat-automation-tab"]');
  await user.see('[data-testid="chat-automation-bot-dialog"]', 'Biz Bot');
  await user.see('[data-testid="chat-automation-permission-editUsername"] button[role="switch"][aria-checked="true"]');
  await user.see('[data-testid="chat-automation-permission-viewGifts"] button[role="switch"][aria-checked="true"]');
  await user.see('[data-testid="chat-automation-included-chats"]', 'Contacts');
  await user.see('[data-testid="chat-automation-excluded-chats"]', '1 user');
  await closeActiveLeftTab(user);
  await user.gone('[data-testid="chat-automation-tab"]');
  await closeActiveLeftTab(user);
  await closeSettings(user);

  // Open Bob's chat -> top plate allows pausing, resuming and revoking bot access for this chat.
  await user.click('.chatlist-chat', 'Bob');
  await user.see('[data-testid="chat-automation-plate"]:not(.hide)', 'Biz Bot');
  server.failNext('account.toggleConnectedBotPaused', 'PEER_ID_INVALID');
  await user.click('[data-testid="chat-automation-toggle"]');
  await server.request('account.toggleConnectedBotPaused', (p) => p.paused);
  await user.see('[data-testid="chat-automation-toggle"]:not([disabled])', 'Stop');

  await user.click('[data-testid="chat-automation-toggle"]');
  const pauseReq = await server.request('account.toggleConnectedBotPaused', (p, req) => p.paused && !req.error);
  expect(pauseReq.params.peer.user_id).toBe(bob.id);
  await user.see('[data-testid="chat-automation-toggle"]:not([disabled])', 'Start');

  await user.click('[data-testid="chat-automation-toggle"]:not([disabled])');
  await server.request('account.toggleConnectedBotPaused', (p) => p.paused === false);
  await user.see('[data-testid="chat-automation-toggle"]:not([disabled])', 'Stop');

  const removeBot = async() => {
    await user.click('[data-testid="chat-automation-menu-button"]');
    await user.click('[data-testid="chat-automation-remove-from-chat"]');
  };
  server.failNext('account.disablePeerConnectedBot', 'PEER_ID_INVALID');
  await removeBot();
  await server.request('account.disablePeerConnectedBot');
  await user.see('[data-testid="chat-automation-plate"]:not(.hide)', 'Biz Bot');

  await removeBot();
  const disablePeerReq = await server.request('account.disablePeerConnectedBot', (_p, req) => !req.error);
  expect(disablePeerReq.params.peer.user_id).toBe(bob.id);
  await user.see('[data-testid="chat-automation-plate"].hide');

  // Server pushes a pending bot connection review -> user confirms it from sidebar notice.
  world.publish(alice.id, {
    _: 'updateNewBotConnection',
    pFlags: {},
    bot_id: bizBot.id,
    date: ++world.now,
    device: 'Safari',
    location: 'Paris'
  });
  await user.see('[data-testid="chat-automation-connection-review"]', 'Safari, Paris');
  await user.click('[data-testid="chat-automation-review-confirm"]');
  const confirmReq = await server.request('account.confirmBotConnection');
  expect(confirmReq.params.bot_id.user_id).toBe(bizBot.id);
  await user.gone('[data-testid="chat-automation-connection-review"]');
  await dismissToast(user);

  // Open Active Sessions -> inspect Connected Bot session details, manage automation, and terminate bot connection.
  await openSettings(user);
  await user.click('[data-testid="settings-row-active-sessions"]');
  await user.see('[data-testid="active-sessions-settings"]');
  await user.click(`[data-business-bot="${bizBot.id}"]`);
  await user.see('[data-testid="connected-bot-session"]');
  await user.see('[data-testid="connected-bot-session-details"]', 'Ugram Web');
  await user.see('[data-testid="connected-bot-session-details"]', 'Localhost');

  await user.click('[data-testid="connected-bot-session-manage"]');
  await user.see('[data-testid="chat-automation-tab"]');
  await closeActiveLeftTab(user);
  await user.see('[data-testid="connected-bot-session"]');

  await user.click('[data-testid="connected-bot-session-terminate"]');
  await user.see('[data-testid="connected-bot-session-terminate-dialog"]');
  await user.click('[data-testid="connected-bot-session-terminate-dialog-cancel"]');
  await user.gone('[data-testid="connected-bot-session-terminate-dialog"]');

  await user.click('[data-testid="connected-bot-session-terminate"]');
  await user.see('[data-testid="connected-bot-session-terminate-dialog"]');
  await user.click('[data-testid="connected-bot-session-terminate-dialog-confirm"]');
  const terminateReq = await server.request('account.updateConnectedBot', (p) => !!p.pFlags?.deleted);
  expect(terminateReq.params.bot.user_id).toBe(bizBot.id);
  await user.gone('[data-testid="connected-bot-session"]');
  await user.gone(`[data-business-bot="${bizBot.id}"]`);
}, 60_000);
