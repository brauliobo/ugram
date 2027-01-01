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
  const extraArchived = Array.from({length: 11}, (_, i) => {
    const u = world.addUser({firstName: `Arch${i + 1}`, phone: `155502000${String(i).padStart(2, '0')}`});
    world.send(u.id, peerUser(alice), {text: `Old ${i + 1}`});
    world.read(alice.id, peerUser(u));
    moveToFolder(world, alice.id, peerUser(u), 1, {notify: false});
    return u;
  });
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

  // With 11 archived chats (limit 10 -> hasMore), unarchiving two back-to-back backfills Arch1 without reviving Arch10/Arch11.
  await user.see('[data-testid="native-archive-dialog"] .archive-dialog-subtitle', 'Arch11');
  moveToFolder(world, alice.id, peerUser(extraArchived[10]), 0);
  moveToFolder(world, alice.id, peerUser(extraArchived[9]), 0);
  await user.see('[data-testid="native-archive-dialog"] .archive-dialog-subtitle', 'Arch1');
  await user.gone('[data-testid="native-archive-dialog"] .archive-dialog-subtitle', 'Arch10');
  await user.gone('[data-testid="native-archive-dialog"] .archive-dialog-subtitle', 'Arch11');

  // Archive Bob -> moves to top of Archived Chats with preview and unread count 1.
  await chooseChatMenu(server, user, 'Bob', 'Archive');
  expect((await server.request('folders.editPeerFolders')).params.folder_peers[0].folder_id).toBe(1);
  await seeChatOrder(server, ['Carol', 'Dave', 'Arch11', 'Arch10']);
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

  // Open Archived Chats and verify Bob is first.
  await user.click('[data-testid="native-archive-dialog"]');
  await user.see('[data-testid="archived-tab"][data-ready="true"]');
  const archivedContainer = document.getElementById('chats-archived-container');
  await seeChatOrder(server, ['Bob', ...extraArchived.slice(0, 9).reverse().map((_, i) => `Arch${9 - i}`)], archivedContainer);

  // Another device archives Carol -> Archived Chats and Archive row preview/count update live.
  moveToFolder(world, alice.id, peerUser(carol), 1);
  await seeChatOrder(server, ['Bob', 'Carol', ...extraArchived.slice(0, 9).reverse().map((_, i) => `Arch${9 - i}`)], archivedContainer);
  await user.see('[data-testid="native-archive-dialog"] .archive-dialog-unread-badge', '2');

  // Unarchive Bob from inside Archived Chats -> moves back to All Chats, Archive count becomes 1.
  await chooseChatMenu(server, user, 'Bob', 'Unarchive', archivedContainer);
  await seeChatOrder(server, ['Carol', ...extraArchived.slice(0, 9).reverse().map((_, i) => `Arch${9 - i}`)], archivedContainer);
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
  await user.click('.sidebar-slider-item:has([data-testid="archive-settings"]) .sidebar-close-button');
  await user.gone('[data-testid="archive-settings"]');

  // Unarchive the remaining archived chats -> Archived Chats shows empty state and Archive row disappears.
  for(const u of extraArchived.slice(0, 9)) {
    moveToFolder(world, alice.id, peerUser(u), 0);
  }
  await chooseChatMenu(server, user, 'Carol', 'Unarchive', archivedContainer);
  await user.see('[data-testid="archived-tab"] .archived-tab-state', 'Folder is empty');
  await user.gone('[data-testid="native-archive-dialog"]');
});
