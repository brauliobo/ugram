import {boot} from '../app';
import {peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {addStory, moveToFolder} from '../../telegramApi/world/chatlist';
import {
  chooseChatMenu,
  giveViewportHeight,
  seeChatOrder
} from './helpers';

it('archives and unarchives chats, toggles the archive row and stories rail, and saves archive settings', async() => {
  giveViewportHeight();
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const carol = world.addUser({firstName: 'Carol', phone: '15550100003'});
  const dave = world.addUser({firstName: 'Dave', phone: '15550100004'});

  world.send(dave.id, peerUser(alice), {text: 'Hi Dave'});
  world.send(carol.id, peerUser(alice), {text: 'Hi Carol'});
  world.send(bob.id, peerUser(alice), {text: 'One from Bob'});
  world.send(bob.id, peerUser(alice), {text: 'Two from Bob'});
  addStory(world, carol, {notify: false});

  const {user} = await boot({server, accounts: [alice]});
  await user.see('.chatlist-chat .dialog-subtitle', 'Two from Bob');
  await seeChatOrder(server, ['Bob', 'Carol', 'Dave']);

  // Stories rail expands when stories exist (showing Carol's story item).
  await user.see('[data-testid="stories-rail"]:not(.is-empty) .stories-rail-item');

  // Archive Bob -> disappears from All Chats and creates the Archive row with preview and unread count.
  await chooseChatMenu(server, user, 'Bob', 'Archive');
  expect((await server.request('folders.editPeerFolders')).params.folder_peers[0].folder_id).toBe(1);
  await seeChatOrder(server, ['Carol', 'Dave']);
  await user.see('[data-testid="native-archive-dialog"] .archive-dialog-title', 'Archived Chats');
  await user.see('[data-testid="native-archive-dialog"] .archive-dialog-subtitle', 'Bob');
  await user.see('[data-testid="native-archive-dialog"] .archive-dialog-unread-badge', '1');

  // Hide from Chat List collapses the Archive row while keeping its unread badge; Show expands it again.
  await user.contextMenu('[data-testid="native-archive-dialog"]');
  await user.click('.btn-menu.active .btn-menu-item', 'Hide from Chat List');
  await user.see('[data-testid="native-archive-dialog"].is-collapsed .archive-dialog-unread-badge', '1');
  await user.contextMenu('[data-testid="native-archive-dialog"]');
  await user.click('.btn-menu.active .btn-menu-item', 'Show in Chat List');
  await user.see('[data-testid="native-archive-dialog"]:not(.is-collapsed) .archive-dialog-subtitle', 'Bob');

  // Open Archived Chats and verify Bob is inside.
  await user.click('[data-testid="native-archive-dialog"]');
  await user.see('[data-testid="archived-tab"][data-ready="true"]');
  const archivedContainer = document.getElementById('chats-archived-container');
  await seeChatOrder(server, ['Bob'], archivedContainer);

  // Another device archives Carol -> Archived Chats and Archive row preview/count update live.
  moveToFolder(world, alice.id, peerUser(carol), 1);
  await seeChatOrder(server, ['Bob', 'Carol'], archivedContainer);
  await user.see('[data-testid="native-archive-dialog"] .archive-dialog-unread-badge', '2');

  // Unarchive Bob from inside Archived Chats -> moves back to All Chats, Archive count becomes 1.
  await chooseChatMenu(server, user, 'Bob', 'Unarchive', archivedContainer);
  await seeChatOrder(server, ['Carol'], archivedContainer);
  await user.see('[data-testid="native-archive-dialog"] .archive-dialog-unread-badge', '1');
  expect(world.dialogState(alice.id, peerUser(bob)).folderId).toBe(0);
  expect(world.dialogState(alice.id, peerUser(carol)).folderId).toBe(1);

  // Open Archive Settings, toggle keep-folders & keep-unmuted, save, and verify server + reopened UI match.
  await user.click('[data-testid="archived-menu"]');
  await user.click('[data-testid="archived-open-settings"]');
  await user.see('[data-testid="archive-settings"] [data-testid="archive-settings-keep-unmuted"]');
  await server.request('account.getGlobalPrivacySettings');
  await user.see('[data-testid="archive-settings-keep-folders"]');
  await user.click('[data-testid="archive-settings-keep-unmuted"]');
  await user.gone('[data-testid="archive-settings-folders"]');
  await user.click('[data-testid="archive-settings-save"]');
  const saved = await server.request('account.setGlobalPrivacySettings');
  expect(saved.params.settings.pFlags.keep_archived_unmuted).toBe(true);
  await user.gone('[data-testid="archive-settings"]');

  await user.click('[data-testid="archived-menu"]');
  await user.click('[data-testid="archived-open-settings"]');
  const toggle = await user.see('[data-testid="archive-settings-keep-unmuted"]');
  expect(toggle.checked).toBe(true);
  await user.click('#chats-archived-container .sidebar-close-button');

  // Unarchive the last chat (Carol) -> Archived Chats shows empty state and Archive row disappears.
  await chooseChatMenu(server, user, 'Carol', 'Unarchive', archivedContainer);
  await user.see('[data-testid="archived-tab"] .archived-tab-state', 'Folder is empty');
  await user.gone('[data-testid="native-archive-dialog"]');
});
