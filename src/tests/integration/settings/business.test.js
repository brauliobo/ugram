import {boot} from '../app';
import {peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {settingsState} from '../../telegramApi/world/settings';
import {chooseSelectOption, closeActiveLeftTab, closeSettings, dismissToast, openSettings, toggleCheckbox} from './helpers';

it('configures Telegram Business hours, location, greeting and away recipients, quick replies, chat links and slash autocomplete', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', username: 'alice_biz', phone: '15550100001'});
  alice.premium = true;
  const bob = world.addUser({firstName: 'Bob', username: 'bob_client', phone: '15550100002'});
  world.addContact(alice, bob);
  world.addContact(bob, alice);
  const group = world.addGroup({title: 'Team Chat', creator: alice, members: [alice, bob]});
  world.send(bob.id, group.peer, {text: 'Group hello'});

  const bobState = settingsState(world, bob.id);
  bobState.businessChatLinks.push({
    _: 'businessChatLink',
    pFlags: {},
    link: 'https://t.me/m/boblink',
    title: 'Book demo',
    message: 'Hi Bob, booking a demo!',
    views: 3
  });
  world.send(bob.id, peerUser(alice), {
    text: 'Use https://t.me/m/boblink',
    entities: [{_: 'messageEntityUrl', offset: 4, length: 22}]
  });

  // Seed an Away Message using "only selected chats" (exclude_selected omitted, specific user ID)
  // so reopening and saving proves it never flips into "all except selected".
  const aliceState = settingsState(world, alice.id);
  world.account(alice.id).quickReplies = [{
    shortcutId: 1,
    shortcut: 'away_note',
    messages: [{
      _: 'message',
      pFlags: {out: true},
      id: 9001,
      peer_id: peerUser(alice),
      date: ++world.now,
      message: 'Be right back!',
      quick_reply_shortcut_id: 1
    }]
  }];
  aliceState.businessAwayMessage = {
    _: 'businessAwayMessage',
    pFlags: {},
    shortcut_id: 1,
    schedule: {_: 'businessAwayMessageScheduleAlways'},
    recipients: {_: 'businessRecipients', pFlags: {existing_chats: true}, users: [bob.id]}
  };

  const {user} = await boot({server, accounts: [alice]});

  await openSettings(user);
  await user.click('[data-testid="settings-row-business"]');
  await user.see('[data-testid="telegram-business-tab"]');
  await server.request('messages.getQuickReplies');
  await server.request('account.getBusinessChatLinks');

  // 1. Business Intro (Start Page)
  await user.type('[data-testid="business-intro-title"]', 'Studio Shop');
  await user.type('[data-testid="business-intro-description"]', 'Open daily');
  await user.click('[data-testid="business-intro-save"]');
  const introReq = await server.request('account.updateBusinessIntro');
  expect(introReq.params.intro).toMatchObject({title: 'Studio Shop', description: 'Open daily'});
  await dismissToast(user, 'Saved');

  // 2. Business Hours: preset, timezone, add/remove interval, save, clear, then re-apply & save
  await user.click('[data-testid="business-row-hours"]');
  await user.see('[data-testid="business-hours-tab"]');
  await user.click('[data-testid="business-hours-preset-weekdays"]');
  await user.see('[data-testid="business-hours-timezone"]:not([disabled])');
  await chooseSelectOption(user, 'business-hours-timezone', 'UTC');
  await user.click('[data-testid="business-hours-add-interval-mon"]');
  await user.see('[data-testid="business-hours-start-mon-1"]');
  expect((await user.see('[data-testid="business-hours-start-mon-1"]')).value).toBe('13:00');
  const monCard = await user.see('[data-testid="business-hours-day-mon"]');
  monCard.querySelector('button[aria-label="Delete"]').click();
  await user.gone('[data-testid="business-hours-start-mon-1"]');
  await user.type('[data-testid="business-hours-start-mon-0"]', '08:30');
  await user.type('[data-testid="business-hours-end-mon-0"]', '18:00');
  await user.click('[data-testid="business-hours-save"]');
  await user.see('[data-testid="business-hours-saved"]');
  const hoursReq = await server.request('account.updateBusinessWorkHours');
  expect(hoursReq.params.business_work_hours.timezone_id).toBe('UTC');
  expect(hoursReq.params.business_work_hours.weekly_open[0]).toMatchObject({start_minute: 510, end_minute: 1080});
  await dismissToast(user, 'Saved');
  await user.click('[data-testid="business-hours-clear"]');
  await dismissToast(user, 'Saved');
  await user.click('[data-testid="business-hours-preset-weekdays"]');
  await user.type('[data-testid="business-hours-start-mon-0"]', '08:30');
  await user.type('[data-testid="business-hours-end-mon-0"]', '18:00');
  await user.click('[data-testid="business-hours-save"]');
  await dismissToast(user, 'Saved');
  await closeActiveLeftTab(user);
  await user.gone('[data-testid="business-hours-tab"]');
  await user.see('[data-testid="business-row-hours-value"]', '5/7 days');

  // 3. Business Location: validation error, server error, then valid save
  await user.click('[data-testid="business-row-location"]');
  await user.see('[data-testid="business-location-tab"]');
  await user.type('[data-testid="business-location-address"]', 'Av. Paulista 1000');
  await user.type('[data-testid="business-location-lat"]', '999');
  await user.type('[data-testid="business-location-lng"]', '-46.65');
  await user.click('[data-testid="business-location-save"]');
  await user.see('[data-testid="business-location-error"]');
  expect(server.requestsOf('account.updateBusinessLocation')).toHaveLength(0);

  await user.type('[data-testid="business-location-lat"]', '-23.56');
  server.failNext('account.updateBusinessLocation', 'BUSINESS_ADDRESS_ACTIVE');
  await user.click('[data-testid="business-location-save"]');
  await user.see('[data-testid="business-location-error"]');
  expect(server.requestsOf('account.updateBusinessLocation')[0].error?.type).toBe('BUSINESS_ADDRESS_ACTIVE');
  await user.see('[data-testid="business-location-save"]:not([disabled])');

  await user.click('[data-testid="business-location-save"]');
  await user.see('[data-testid="business-location-saved"]');
  const locReq = server.requestsOf('account.updateBusinessLocation').at(-1);
  expect(locReq.error).toBeUndefined();
  expect(locReq.params.address).toBe('Av. Paulista 1000');
  await dismissToast(user, 'Saved');
  await closeActiveLeftTab(user);
  await user.gone('[data-testid="business-location-tab"]');
  await user.see('[data-testid="business-row-location-value"]', 'Av. Paulista 1000');

  // 4. Quick Replies: server validation error, create, edit shortcut, reorder, delete
  await user.click('[data-testid="business-row-quick-replies"]');
  await user.see('[data-testid="quick-replies-tab"]');

  server.failNext('messages.checkQuickReplyShortcut', 'SHORTCUT_INVALID');
  await user.type('[data-testid="quick-reply-new-shortcut"]', '/bad');
  await user.type('[data-testid="quick-reply-new-message"]', 'Ignored');
  await user.see('[data-testid="quick-reply-create-btn"]:not([disabled])');
  await user.click('[data-testid="quick-reply-create-btn"]');
  await user.see('[data-testid="quick-replies-error"]');

  await user.type('[data-testid="quick-reply-new-shortcut"]', '/hello');
  await user.type('[data-testid="quick-reply-new-message"]', 'Hello! How can I help?');
  await user.see('[data-testid="quick-reply-create-btn"]:not([disabled])');
  await user.click('[data-testid="quick-reply-create-btn"]');
  await user.see('[data-testid="quick-reply-item-2"]', '/hello');
  await dismissToast(user, 'Saved');

  await user.see('[data-testid="quick-reply-edit-2"]:not([disabled])');
  await user.click('[data-testid="quick-reply-edit-2"]');
  await user.type('[data-testid="quick-reply-edit-input-2"]', 'welcome');
  await user.see('[data-testid="quick-reply-edit-save-2"]:not([disabled])');
  await user.click('[data-testid="quick-reply-edit-save-2"]');
  await server.request('messages.editQuickReplyShortcut');
  await user.see('[data-testid="quick-reply-item-2"]', '/welcome');
  await dismissToast(user, 'Saved');

  await user.type('[data-testid="quick-reply-new-shortcut"]', '/temp');
  await user.type('[data-testid="quick-reply-new-message"]', 'Temporary reply');
  await user.see('[data-testid="quick-reply-create-btn"]:not([disabled])');
  await user.click('[data-testid="quick-reply-create-btn"]');
  await user.see('[data-testid="quick-reply-item-3"]', '/temp');
  await dismissToast(user, 'Saved');
  await user.see('[data-testid="quick-reply-move-up-3"]:not([disabled])');
  await user.click('[data-testid="quick-reply-move-up-3"]');
  await server.request('messages.reorderQuickReplies');
  await user.see('[data-testid="quick-reply-delete-3"]:not([disabled])');
  await user.click('[data-testid="quick-reply-delete-3"]');
  await server.request('messages.deleteQuickReplyShortcut');
  await user.gone('[data-testid="quick-reply-item-3"]');

  // Server live updateDeleteQuickReplyMessages & updateQuickReplies sync without reload.
  world.publish(alice.id, {
    _: 'updateNewQuickReply',
    quick_reply: {_: 'quickReply', shortcut_id: 2, shortcut: 'welcome', top_message: 9002, count: 1}
  });
  await closeActiveLeftTab(user);
  await user.gone('[data-testid="quick-replies-tab"]');

  // 5. Greeting & Away Messages: Contacts-only greeting + only-selected-chats away preserved across close & reopen
  await user.click('[data-testid="business-row-messages"]');
  await user.see('[data-testid="business-messages-tab"]');
  await toggleCheckbox(user, '[data-testid="business-greeting-enabled"]', true);
  await user.see('[data-testid="business-greeting-shortcut"][role="combobox"]');
  await chooseSelectOption(user, 'business-greeting-shortcut', '2');
  await chooseSelectOption(user, 'business-greeting-days', '14');
  await toggleCheckbox(user, '[data-testid="business-greeting-new-chats"]', false);
  await toggleCheckbox(user, '[data-testid="business-greeting-existing-chats"]', false);
  await toggleCheckbox(user, '[data-testid="business-greeting-contacts"]', true);
  await toggleCheckbox(user, '[data-testid="business-greeting-non-contacts"]', false);
  await user.click('[data-testid="business-greeting-save"]');
  await user.see('[data-testid="business-greeting-saved"]');
  await dismissToast(user, 'Saved');

  const greetingReq = await server.request('account.updateBusinessGreetingMessage');
  expect(greetingReq.params.message.no_activity_days).toBe(14);
  expect(greetingReq.params.message.recipients.pFlags.contacts).toBe(true);
  expect(greetingReq.params.message.recipients.pFlags.exclude_selected).toBeFalsy();
  expect(aliceState.businessGreetingMessage.recipients.pFlags.exclude_selected).toBeUndefined();

  await user.click('[data-testid="business-messages-tab-away"]');
  await user.see('[data-testid="business-away-panel"]');
  expect((await user.see('[data-testid="business-away-enabled"]')).checked).toBe(true);
  await chooseSelectOption(user, 'business-away-schedule', 'outsideWorkingHours');
  await toggleCheckbox(user, '[data-testid="business-away-offline-only"]', true);
  await user.click('[data-testid="business-away-save"]');
  await user.see('[data-testid="business-away-saved"]');
  await dismissToast(user, 'Saved');

  const awayReq = await server.request('account.updateBusinessAwayMessage');
  expect(awayReq.params.message.pFlags.offline_only).toBe(true);
  expect(awayReq.params.message.schedule._).toBe('businessAwayMessageScheduleOutsideWorkHours');
  expect(awayReq.params.message.recipients.pFlags.exclude_selected).toBeFalsy();
  expect(awayReq.params.message.recipients.users).toHaveLength(1);
  expect(aliceState.businessAwayMessage.recipients.pFlags.exclude_selected).toBeUndefined();

  // Close Messages, Business Hub, and Settings completely, then reopen -> recipients match!
  await closeActiveLeftTab(user);
  await user.gone('[data-testid="business-messages-tab"]');
  await closeActiveLeftTab(user);
  await user.gone('[data-testid="telegram-business-tab"]');
  await closeSettings(user);

  await openSettings(user);
  await user.click('[data-testid="settings-row-business"]');
  await user.see('[data-testid="business-row-hours-value"]', '5/7 days');
  await user.click('[data-testid="business-row-messages"]');
  await user.see('[data-testid="business-messages-tab"]');
  await user.see('[data-testid="business-greeting-enabled"]:checked');
  expect((await user.see('[data-testid="business-greeting-contacts"]')).checked).toBe(true);
  expect((await user.see('[data-testid="business-greeting-new-chats"]')).checked).toBe(false);
  expect((await user.see('[data-testid="business-greeting-existing-chats"]')).checked).toBe(false);
  expect((await user.see('[data-testid="business-greeting-non-contacts"]')).checked).toBe(false);

  await user.click('[data-testid="business-messages-tab-away"]');
  await user.see('[data-testid="business-away-enabled"]:checked');
  expect((await user.see('[data-testid="business-away-offline-only"]')).checked).toBe(true);
  expect((await user.see('[data-testid="business-away-existing-chats"]')).checked).toBe(true);
  expect((await user.see('[data-testid="business-away-new-chats"]')).checked).toBe(false);
  await closeActiveLeftTab(user);
  await user.gone('[data-testid="business-messages-tab"]');

  // 6. Business Chat Links: create, edit, delete
  await user.click('[data-testid="business-row-chat-links"]');
  await user.see('[data-testid="business-chat-links-tab"]');
  await user.type('[data-testid="business-chat-link-title-input"]', 'Sales');
  await user.type('[data-testid="business-chat-link-message-input"]', 'Tell me about pricing');
  await user.click('[data-testid="business-chat-link-submit"]');
  await server.request('account.createBusinessChatLink');
  await user.see('[data-testid="business-chat-link-item-link1"]', 'Sales');
  await dismissToast(user, 'Saved');

  await user.click('[data-testid="business-chat-link-copy-link1"]');
  await dismissToast(user);

  await user.see('[data-testid="business-chat-link-edit-link1"]:not([disabled])');
  await user.click('[data-testid="business-chat-link-edit-link1"]');
  await user.type('[data-testid="business-chat-link-title-input"]', 'Priority Support');
  await user.see('[data-testid="business-chat-link-submit"]:not([disabled])');
  await user.click('[data-testid="business-chat-link-submit"]');
  await server.request('account.editBusinessChatLink');
  await user.see('[data-testid="business-chat-link-item-link1"]', 'Priority Support');
  await dismissToast(user, 'Saved');

  await user.see('[data-testid="business-chat-link-delete-link1"]:not([disabled])');
  await user.click('[data-testid="business-chat-link-delete-link1"]');
  await server.request('account.deleteBusinessChatLink');
  await user.gone('[data-testid="business-chat-link-item-link1"]');
  await closeActiveLeftTab(user);
  await user.gone('[data-testid="business-chat-links-tab"]');

  // Navigation check for Chatbots section (full flow in E14)
  await user.click('[data-testid="business-row-chatbots"]');
  await user.see('[data-testid="chat-automation-tab"]');
  await closeActiveLeftTab(user);
  await user.gone('[data-testid="chat-automation-tab"]');

  await closeActiveLeftTab(user);
  await user.gone('[data-testid="telegram-business-tab"]');
  await closeSettings(user);

  // 7. "/" quick reply autocomplete does NOT trigger in group chats, only private chats + resolve Business Chat Link
  await user.click('.chatlist-chat', 'Team Chat');
  await user.see('.chat.tabs-tab.active .bubble .translatable-message', 'Group hello');
  const groupComposer = await user.see('.chat.tabs-tab.active .input-message-input[data-peer-id]');
  groupComposer.focus();
  groupComposer.textContent = '/wel';
  const gRange = document.createRange();
  gRange.setStart(groupComposer.firstChild, groupComposer.firstChild.textContent.length);
  gRange.collapse(true);
  const gSel = window.getSelection();
  gSel.removeAllRanges();
  gSel.addRange(gRange);
  groupComposer.dispatchEvent(new InputEvent('input', {bubbles: true, inputType: 'insertText', data: 'l'}));
  await user.gone('[data-testid="quick-reply-helper"].is-visible');

  await user.click('.chatlist-chat', 'Bob');
  await user.see('.chat.tabs-tab.active .bubble .translatable-message', 'boblink');

  const composer = await user.see('.chat.tabs-tab.active .input-message-input[data-peer-id]');
  composer.focus();
  composer.textContent = '/wel';
  const range = document.createRange();
  range.setStart(composer.firstChild, composer.firstChild.textContent.length);
  range.collapse(true);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  composer.dispatchEvent(new InputEvent('input', {bubbles: true, inputType: 'insertText', data: 'l'}));

  const suggestion = await user.see('[data-testid="quick-reply-suggestion-2"]', '/welcome');
  suggestion.click();
  await server.request('messages.getQuickReplyMessages');
  await server.request('messages.sendQuickReplyMessages');
  await user.see('.chat.tabs-tab.active .bubble.is-out .translatable-message', 'Hello! How can I help?');

  await user.click('.chat.tabs-tab.active .bubble .anchor-url', 'boblink');
  await server.request('account.resolveBusinessChatLink');
  await user.see('.chat.tabs-tab.active .input-message-input[data-peer-id]', 'Hi Bob, booking a demo!');
});
