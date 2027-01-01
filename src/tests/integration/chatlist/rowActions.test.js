import {boot} from '../app';
import {peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {peerKey} from '../../telegramApi/world/entities';
import {pinnedOrder, reorderPinned, setPinned} from '../../telegramApi/world/chatlist';
import {
  chatRow,
  chatTitles,
  chooseChatMenu,
  giveViewportHeight,
  seeChatHasUnread,
  seeChatMuted,
  seeChatOrder,
  seeChatPinned,
  seeChatUnread
} from './helpers';

it('previews, pins, reorders pins, mutes, marks unread, and deletes chats from row actions', async() => {
  giveViewportHeight();
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const [p1, p2, u1, u2, u3, u4] = ['Pat', 'Pam', 'Uma', 'Ugo', 'Uri', 'Ula']
  .map((firstName, i) => world.addUser({firstName, phone: `1555010001${i}`}));

  world.send(p2.id, peerUser(alice), {text: 'Pinned second'});
  world.send(p1.id, peerUser(alice), {text: 'Pinned first'});
  world.send(u4.id, peerUser(alice), {text: 'Delete me'});
  world.send(alice.id, peerUser(u3), {text: 'Read chat'});
  world.send(u2.id, peerUser(alice), {text: 'Mute me'});
  world.send(u1.id, peerUser(alice), {text: 'Preview me'});
  // Pin Pam first then Pat so Pat is #1 and Pam is #2.
  setPinned(world, alice.id, peerUser(p2), true, {notify: false});
  setPinned(world, alice.id, peerUser(p1), true, {notify: false});

  const {user} = await boot({server, accounts: [alice]});
  await user.see('.chatlist-chat .dialog-subtitle', 'Pinned second');
  await seeChatOrder(server, ['Pat', 'Pam', 'Uma', 'Ugo', 'Uri', 'Ula']);
  await seeChatPinned(server, 'Pat', true);
  await seeChatPinned(server, 'Pam', true);

  // A new message in the 2nd pinned chat keeps it below the 1st pinned chat.
  server.device(p2).send(alice, 'Newer in Pam');
  await user.see('.chatlist-chat .dialog-subtitle', 'Newer in Pam');
  expect(chatTitles()).toEqual(['Pat', 'Pam', 'Uma', 'Ugo', 'Uri', 'Ula']);

  // Preview a chat row, toggle unread inside the preview popup, and close with Escape.
  await chooseChatMenu(server, user, 'Uma', 'Preview');
  await user.see('[data-testid="chat-preview-popup"] .chat-preview.active', 'Preview me');
  expect((await server.request('messages.getHistory', (params) => params.peer.user_id === u1.id)).params.peer.user_id).toBe(u1.id);
  await user.click('[data-testid="chat-preview-unread"]', 'Mark as read');
  await server.request('messages.readHistory', (params) => params.peer.user_id === u1.id);
  await seeChatUnread(server, 'Uma', '');
  await user.see('[data-testid="chat-preview-unread"]', 'Mark as unread');
  await user.press('[data-testid="chat-preview-surface"]', 'Escape');
  await user.gone('[data-testid="chat-preview-popup"]');

  // Pin Uma -> moves to the top of pinned chats; unpin Pam -> drops back below pinned chats.
  await chooseChatMenu(server, user, 'Uma', 'Pin');
  await seeChatOrder(server, ['Uma', 'Pat', 'Pam', 'Ugo', 'Uri', 'Ula']);
  await seeChatPinned(server, 'Uma', true);
  expect((await server.request('messages.toggleDialogPin')).params.pFlags.pinned).toBe(true);

  await chooseChatMenu(server, user, 'Pam', 'Unpin');
  await seeChatOrder(server, ['Uma', 'Pat', 'Pam', 'Ugo', 'Uri', 'Ula']);
  await seeChatPinned(server, 'Pam', false);

  // Reorder pinned chats from another device -> Pat becomes #1, Uma becomes #2.
  reorderPinned(world, alice.id, 0, [peerUser(p1), peerUser(u1)]);
  await seeChatOrder(server, ['Pat', 'Uma', 'Pam', 'Ugo', 'Uri', 'Ula']);

  // Pinning when server rejects with PINNED_DIALOGS_TOO_MUCH shows the limit popup and keeps Ugo unpinned.
  server.failNext('messages.toggleDialogPin', 'PINNED_DIALOGS_TOO_MUCH');
  await chooseChatMenu(server, user, 'Ugo', 'Pin');
  await user.see('.popup-limit', 'Limit Reached');
  await user.click('.popup-limit button', 'Cancel');
  await user.gone('.popup-limit');
  await seeChatPinned(server, 'Ugo', false);

  // Mute Ugo then unmute Ugo.
  await chooseChatMenu(server, user, 'Ugo', 'Mute');
  await user.click('[data-testid="mute-confirm"]');
  await user.gone('[data-testid="mute-popup"]');
  await server.request('account.updateNotifySettings');
  await seeChatMuted(server, 'Ugo', true);
  await chooseChatMenu(server, user, 'Ugo', 'Unmute');
  await seeChatMuted(server, 'Ugo', false);

  // Mute Pam and leave her muted so we check server state below.
  await chooseChatMenu(server, user, 'Pam', 'Mute');
  await user.click('[data-testid="mute-confirm"]');
  await user.gone('[data-testid="mute-popup"]');
  await seeChatMuted(server, 'Pam', true);

  // Mark Uri unread, then mark read.
  await chooseChatMenu(server, user, 'Uri', 'Mark as unread');
  await seeChatHasUnread(server, 'Uri', true);
  expect((await server.request('messages.markDialogUnread')).params.pFlags.unread).toBe(true);
  await chooseChatMenu(server, user, 'Uri', 'Mark as read');
  await seeChatHasUnread(server, 'Uri', false);

  // Leave Uri marked unread for server state verification.
  await chooseChatMenu(server, user, 'Uri', 'Mark as unread');
  await seeChatHasUnread(server, 'Uri', true);

  // Delete Ula.
  await chooseChatMenu(server, user, 'Ula', 'Delete');
  await user.click('.popup-delete-chat button', 'Delete chat');
  await server.request('messages.deleteHistory');
  await user.gone('.chatlist-chat .user-title', 'Ula');
  expect(chatRow('Ula')).toBeUndefined();

  // Reconnect triggers updates.getDifference -> state_synchronized -> messages.getPinnedDialogs.
  server.disconnect();
  server.reconnect();
  const pinnedRes = await server.request('messages.getPinnedDialogs');
  expect(pinnedRes.params.folder_id).toBe(0);
  await seeChatOrder(server, ['Pat', 'Uma', 'Pam', 'Ugo', 'Uri']);

  // Verify authoritative server state matches the final UI.
  expect(pinnedOrder(world, alice.id, 0)).toEqual([peerKey(peerUser(p1)), peerKey(peerUser(u1))]);
  expect(world.dialogState(alice.id, peerUser(p2)).notifySettings.mute_until).toBeGreaterThan(0);
  expect(world.dialogState(alice.id, peerUser(u3)).unreadMark).toBe(true);
  expect(world.dialogState(alice.id, peerUser(u4)).hidden).toBe(true);
});
