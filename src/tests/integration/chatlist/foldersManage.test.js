import {boot} from '../app';
import {peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {until} from '../user';
import {addSuggestedFilter, dialogFilters, setDialogFilter} from '../../telegramApi/world/chatlist';
import {
  giveViewportHeight,
  seeChatOrder
} from './helpers';

const listOrder = () => [...document.querySelectorAll('[data-testid="chat-folders-list"] .folder-category-row[data-filter-id]')]
.map((el) => Number(el.dataset.filterId));

const railOrder = () => [...document.querySelectorAll('#folders-sidebar .folders-sidebar__folder-item[data-filter-id]')]
.map((el) => Number(el.dataset.filterId));

it('creates, edits, reorders, deletes folders, adds a suggested folder, and rolls back failures', async() => {
  giveViewportHeight();
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const carol = world.addUser({firstName: 'Carol', phone: '15550100003'});
  const news = world.addChannel({title: 'Announcements', creator: bob, members: [alice]});
  const club = world.addGroup({title: 'Book club', creator: alice, members: [bob, carol]});

  world.addContact(alice, bob);
  world.send(bob.id, peerUser(alice), {text: 'Hi Bob'});
  world.send(carol.id, peerUser(alice), {text: 'Hi Carol'});
  world.send(bob.id, news.peer, {text: 'Announcement'});
  world.send(bob.id, club.peer, {text: 'Club ping'});

  setDialogFilter(world, alice.id, 2, {
    title: 'Work',
    pFlags: {groups: true}
  }, {notify: false});
  addSuggestedFilter(world, alice.id, 3, {
    title: 'Unread',
    pFlags: {contacts: true, non_contacts: true, groups: true, broadcasts: true, exclude_read: true}
  }, 'All unread chats');

  const {user} = await boot({server, accounts: [alice]});
  await user.see('.chatlist-chat .dialog-subtitle', 'Club ping');
  await until(server, 'initial folders tab', () => !!document.querySelector('#folders-tabs [data-filter-id="2"]'));

  // Open Chat Folders settings and switch to the left rail so list + rail are visible together.
  await user.contextMenu('#folders-tabs .menu-horizontal-div-item[data-filter-id="0"]');
  await user.click('.btn-menu.active .btn-menu-item', 'Edit folders');
  await user.see('[data-testid="chat-folders-tab"][data-ready="true"]');
  await user.click('input[aria-label="Folders on the Left"]');
  await user.see('#folders-sidebar [data-testid="folders-sidebar-list"]');
  await user.see('[data-testid="chat-folder-2"] .folder-category-summary', 'All Groups');
  expect(listOrder()).toEqual([2]);
  expect(railOrder()).toEqual([0, 2]);

  // Add suggested folder -> appears in folder list and rail immediately, disappears from suggested.
  await user.see('[data-testid="chat-folder-suggested-3"]', 'Unread');
  await user.click('[data-testid="chat-folder-suggested-3"] [data-testid="chat-folder-add-suggested"]');
  expect((await server.request('messages.updateDialogFilter', (params) => params.id === 3)).params.filter.title.text).toBe('Unread');
  await user.gone('[data-testid="chat-folder-suggested-3"]');
  await user.see('[data-testid="chat-folder-3"]', 'Unread');
  const summary = await user.see('[data-testid="chat-folder-3"] .folder-category-summary', '2 chats');
  expect(summary.textContent).toContain('1 channel');
  expect(summary.textContent).toContain('1 group');
  await user.see('#folders-sidebar [data-testid="folder-item-3"]', 'Unread');
  expect(listOrder()).toEqual([3, 2]);
  expect(railOrder()).toEqual([0, 3, 2]);

  // Create a new folder: validate empty include locally, pick chats/categories + emoji icon.
  await user.click('[data-testid="chat-folders-create"]');
  await user.see('[data-testid="edit-folder-tab"][data-ready="true"][data-mode="create"]');
  await user.type('[data-testid="edit-folder-name"]', 'Friends');
  await user.click('[data-testid="edit-folder-save"]');
  await user.see('.toast.is-visible', 'Please choose at least one chat for this folder.');
  await user.click('[data-testid="edit-folder-tab"]');
  await user.gone('.toast.is-visible');

  await user.click('[data-testid="edit-folder-add-included"]');
  await user.see('[data-testid="included-chats-tab"][data-mode="included"][data-ready="true"]');
  await user.click('[data-testid="included-category-contacts"]');
  await user.click(`[data-testid="peer-selector-row-${carol.id}"]`);
  await user.click('[data-testid="included-chats-confirm"]');
  await user.see('[data-testid="edit-folder-include-count"]', '1');

  await user.click('[data-testid="folder-icon-picker-trigger"]');
  await user.click('[data-testid="folder-icon-option-cat"]');

  // Server failure on save (FILTER_INCLUDE_EMPTY) keeps editor open and rolls back creation.
  server.failNext('messages.updateDialogFilter', 'FILTER_INCLUDE_EMPTY');
  await user.click('[data-testid="edit-folder-save"]');
  await user.see('.toast.is-visible', 'An error occurred');
  await user.see('[data-testid="edit-folder-tab"]');
  await user.see('[data-testid="edit-folder-save"]:not(:disabled)');
  await user.click('[data-testid="edit-folder-tab"]');
  await user.gone('.toast.is-visible');
  expect(document.querySelector('[data-testid="chat-folder-4"]')).toBeNull();
  expect(document.querySelector('#folders-sidebar [data-testid="folder-item-4"]')).toBeNull();

  // Save again -> creates folder 4 in both folder list and rail.
  await user.click('[data-testid="edit-folder-save"]');
  await user.gone('[data-testid="edit-folder-tab"]');
  await user.see('[data-testid="chat-folder-4"]', 'Friends');
  await user.see('#folders-sidebar [data-testid="folder-item-4"] .folders-sidebar__folder-item-native-emoji', '🐱');
  expect(listOrder()).toEqual([3, 2, 4]);
  expect(railOrder()).toEqual([0, 3, 2, 4]);

  // Edit folder 2 -> rename to Office and add Carol directly.
  await user.click('[data-testid="chat-folder-2"] .folder-category-button');
  await user.see('[data-testid="edit-folder-tab"][data-ready="true"][data-mode="edit"]');
  await user.type('[data-testid="edit-folder-name"]', 'Office');
  await user.click('[data-testid="edit-folder-add-included"]');
  await user.see('[data-testid="included-chats-tab"][data-mode="included"][data-ready="true"]');
  await user.click(`[data-testid="peer-selector-row-${carol.id}"]`);
  await user.click('[data-testid="included-chats-confirm"]');
  await user.gone('[data-testid="included-chats-tab"]');
  await user.see('[data-testid="edit-folder-include-count"]', '1');
  await user.click('[data-testid="edit-folder-add-excluded"]');
  await user.see('[data-testid="included-chats-tab"][data-mode="excluded"][data-ready="true"]');
  await user.click('[data-testid="included-category-exclude_read"]');
  await user.click(`[data-testid="peer-selector-row-${bob.id}"]`);
  await user.click('[data-testid="included-chats-confirm"]');
  await user.gone('[data-testid="included-chats-tab"]');
  await user.click('[data-testid="edit-folder-save"]');
  await user.gone('[data-testid="edit-folder-tab"]');
  await user.see('[data-testid="chat-folder-2"]', 'Office');
  await user.see('#folders-sidebar [data-testid="folder-item-2"] .folders-sidebar__folder-item-name', 'Office');

  // Reorder failure (FILTER_ID_INVALID) rolls back both list and rail; succeeding reorder persists.
  server.failNext('messages.updateDialogFiltersOrder', 'FILTER_ID_INVALID');
  const reorderHandle = '[data-testid="chat-folder-4"] .folder-reorder-handle';
  document.querySelector(reorderHandle).focus();
  await user.press(reorderHandle, ' ');
  await user.press(reorderHandle, 'ArrowUp');
  await user.press(reorderHandle, 'Enter');
  await server.request('messages.updateDialogFiltersOrder');
  await until(server, 'rollback order', () => JSON.stringify(railOrder()) === JSON.stringify([0, 3, 2, 4]) && JSON.stringify(listOrder()) === JSON.stringify([3, 2, 4]));

  document.querySelector(reorderHandle).focus();
  await user.press(reorderHandle, ' ');
  await user.press(reorderHandle, 'ArrowUp');
  await user.press(reorderHandle, 'Enter');
  const orderReq = await server.request('messages.updateDialogFiltersOrder');
  expect(orderReq.params.order).toEqual([0, 3, 4, 2]);
  await until(server, 'reordered order', () => JSON.stringify(railOrder()) === JSON.stringify([0, 3, 4, 2]) && JSON.stringify(listOrder()) === JSON.stringify([3, 4, 2]));

  // Delete folder 3 -> confirm popup -> removed from list, rail, and server.
  await user.click('[data-testid="chat-folder-3"] .folder-category-button');
  await user.see('[data-testid="edit-folder-tab"][data-ready="true"][data-mode="edit"]');
  await user.click('[data-testid="edit-folder-delete"]');
  await user.see('.popup-confirmation', 'Remove Folder');
  await user.click('.popup-confirmation button', 'Delete');
  const deleteReq = await server.request('messages.updateDialogFilter', (params) => params.id === 3 && !params.filter);
  expect(deleteReq.params.id).toBe(3);
  await user.gone('[data-testid="edit-folder-tab"]');
  await user.gone('[data-testid="chat-folder-3"]');
  await user.gone('#folders-sidebar [data-testid="folder-item-3"]');
  expect(railOrder()).toEqual([0, 4, 2]);

  // Close settings, open created folder Friends, and verify reconnect/server state matches.
  await user.click('.sidebar-slider-item:last-child .sidebar-close-button');
  await user.click('#folders-sidebar [data-testid="folder-item-4"] .folders-sidebar__folder-activation');
  await seeChatOrder(server, ['Carol', 'Bob'], () => document.querySelector('#folders-container .folders-scrollable[data-filter-id="4"]'));

  server.disconnect();
  server.reconnect();
  await server.request('updates.getDifference');
  expect(dialogFilters(world, alice.id).map((filter) => ({
    id: filter.id,
    title: filter.title.text,
    emoticon: filter.emoticon
  }))).toEqual([
    {id: 4, title: 'Friends', emoticon: '🐱'},
    {id: 2, title: 'Office', emoticon: undefined}
  ]);
});
