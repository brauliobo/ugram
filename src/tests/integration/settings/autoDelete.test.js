import {boot} from '../app';
import {peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {closeActiveLeftTab, closeSettings, openSettings} from './helpers';

it('sets default auto-delete with unsaved discard and custom duration, sets per-chat auto-delete and shows countdown', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  world.send(bob.id, peerUser(alice), {text: 'Ping'});

  const {user} = await boot({server, accounts: [alice]});

  await openSettings(user);
  await user.click('[data-testid="settings-row-privacy"]');
  await user.see('[data-testid="privacy-row-auto-delete"]:not(.is-disabled)');
  await user.click('[data-testid="privacy-row-auto-delete"]');
  await user.see('[data-testid="auto-delete-messages-settings"]');
  await user.see('[data-testid="auto-delete-option"][data-value="0"][aria-checked="true"]');
  expect(document.querySelectorAll('[data-testid="auto-delete-option"]')).toHaveLength(4);
  await user.see('[data-testid="auto-delete-messages-save"].hide');
  await server.request('messages.getDefaultHistoryTTL');

  // Changing without saving prompts confirmation; Discard preserves original value.
  await user.click('[data-testid="auto-delete-option"][data-value="604800"]');
  await user.see('[data-testid="auto-delete-messages-save"]:not(.hide)');
  await closeActiveLeftTab(user);
  await user.click('.popup-confirmation .popup-button', 'Discard');
  await user.gone('[data-testid="auto-delete-messages-settings"]');
  expect(server.requestsOf('messages.setDefaultHistoryTTL')).toHaveLength(0);

  // Reopen, pick a custom period (2 days = 172800s), save -> Privacy summary updates.
  await user.click('[data-testid="privacy-row-auto-delete"]');
  await user.see('[data-testid="auto-delete-messages-settings"]');
  await user.see('[data-testid="auto-delete-option"][data-value="0"][aria-checked="true"]');

  await user.click('[data-testid="auto-delete-custom-option"]');
  await user.see('[data-testid="auto-delete-custom-time-content"]');
  expect(document.querySelectorAll('[data-testid="auto-delete-duration-option"]')).toHaveLength(17);
  await user.click('[data-testid="auto-delete-duration-option"][data-value="172800"]');
  await user.click('.auto-delete-messages-custom-time-popup .popup-buttons .popup-button', 'Save');
  await user.gone('[data-testid="auto-delete-custom-time-content"]');
  await user.see('[data-testid="auto-delete-option"][data-value="172800"][aria-checked="true"]');

  await user.click('[data-testid="auto-delete-messages-save"]');
  const defaultReq = await server.request('messages.setDefaultHistoryTTL');
  expect(defaultReq.params.period).toBe(172800);
  await user.gone('[data-testid="auto-delete-messages-settings"]');
  await user.see('[data-testid="privacy-row-auto-delete"]', '2 days');

  // Reopening Auto-Delete Messages shows persisted custom period.
  await user.click('[data-testid="privacy-row-auto-delete"]');
  await user.see('[data-testid="auto-delete-messages-settings"]');
  await user.see('[data-testid="auto-delete-option"][data-value="172800"][aria-checked="true"]');
  await closeActiveLeftTab(user);
  await user.gone('[data-testid="auto-delete-messages-settings"]');

  await closeActiveLeftTab(user);
  await closeSettings(user);

  // Open Bob's chat: enable per-chat Auto-Delete (1 day = 86400s) from topbar menu.
  await user.click('.chatlist-chat', 'Bob');
  await user.see('.chat.tabs-tab.active .bubble .translatable-message', 'Ping');
  await user.gone('.chat.tabs-tab.active .auto-delete-icon--shifted');

  await user.click('.chat.tabs-tab.active [data-testid="chat-topbar-actions"] > .btn-menu-toggle:last-child');
  const autoDeleteItem = await user.see('.btn-menu.active .btn-menu-item', 'Auto-delete');
  autoDeleteItem.dispatchEvent(new MouseEvent('mouseenter', {bubbles: true}));
  await user.click('.btn-menu-submenu.active .btn-menu-item', 'Other');
  await user.see('[data-testid="auto-delete-custom-time-content"]');
  await user.click('[data-testid="auto-delete-duration-option"][data-value="86400"]');
  await user.click('.auto-delete-messages-custom-time-popup .popup-buttons .popup-button', 'Save');

  const chatTtlReq = await server.request('messages.setHistoryTTL');
  expect(chatTtlReq.params.period).toBe(86400);

  // Service message & composer timer mark appear.
  await user.see('.chat.tabs-tab.active .service-msg', 'You set messages to auto-delete in');
  await user.see('.chat.tabs-tab.active .btn-icon:not(.hide) .auto-delete-icon--shifted');

  // Send a message while TTL is active; context menu shows auto-delete countdown.
  await user.type('.chat.tabs-tab.active .input-message-input', 'Ephemeral ping');
  await user.click('.chat.tabs-tab.active .btn-send');
  await user.see('.chat.tabs-tab.active .bubble .translatable-message', 'Ephemeral ping');
  await user.contextMenu('.chat.tabs-tab.active .bubble', 'Ephemeral ping');
  await user.see('.btn-menu.active context-menu-delete-option-text', 'auto-deletes in');
});
