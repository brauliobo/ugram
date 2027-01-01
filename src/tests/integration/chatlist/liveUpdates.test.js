import {boot} from '../app';
import {peerUser} from '../chat';
import {all} from '../user';
import {TelegramServer} from '../../telegramApi/server';
import {kickFromChannel, renameUser, sendTyping} from '../../telegramApi/world/chatlist';
import {chatRow, chatSubtitle, chatTitles, giveViewportHeight, openChatByTitle, seeChatOrder, seeChatStatus, seeChatUnread} from './helpers';

it('updates chat list order, previews, counters, typing, read ticks and names from live and missed updates', async() => {
  giveViewportHeight();
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const carol = world.addUser({firstName: 'Carol', phone: '15550100003'});
  const dave = world.addUser({firstName: 'Dave', phone: '15550100004'});
  const club = world.addGroup({title: 'Book club', creator: alice, members: [bob, carol]});
  const lounge = world.addSupergroup({title: 'Lounge', creator: alice, members: [bob, carol]});

  const {message: daveMsg} = world.send(dave.id, peerUser(alice), {text: 'Hi from Dave'});
  const {message: bobFirst} = world.send(bob.id, peerUser(alice), {text: 'First from Bob'});
  world.send(carol.id, club.peer, {text: 'Club opening'});
  world.send(alice.id, lounge.peer, {text: 'Lounge open'});
  world.send(alice.id, peerUser(carol), {text: 'Hey Carol'});
  // Make Bob's initial message share the exact same second as Carol's outgoing message to test stable order.
  bobFirst.date = world.now;

  const {user} = await boot({server, accounts: [alice]});
  await user.see('.chatlist-chat .dialog-subtitle', 'Hi from Dave');
  await user.see('.chatlist-chat .dialog-subtitle', 'First from Bob');
  await user.see('.chatlist-chat .dialog-subtitle', 'Hey Carol');

  // Initial order newest-first, unread badges, outgoing sent tick, and no inline --background on rows.
  await seeChatOrder(server, ['Carol', 'Lounge', 'Book club', 'Bob', 'Dave']);
  const initialOrder = chatTitles();
  await seeChatUnread(server, 'Bob', '1');
  await seeChatStatus(server, 'Carol', 'sent');
  await seeChatStatus(server, 'Lounge', 'sent');
  for(const row of all('.chatlist-chat')) {
    expect(row.style.getPropertyValue('--background')).toBe('');
  }

  // Clicking/reading a chat does not flip-flop stable order when timestamps match.
  await openChatByTitle(user, 'Carol');
  await user.see('.bubble.is-out', 'Hey Carol');
  expect(chatTitles()).toEqual(initialOrder);

  // Incoming private message reorders Bob to top, updates preview and unread count.
  const bobSecond = server.device(bob).send(alice, 'Second from Bob');
  await user.see('.chatlist-chat .dialog-subtitle', 'Second from Bob');
  await seeChatOrder(server, ['Bob', 'Carol', 'Lounge', 'Book club', 'Dave']);
  await seeChatUnread(server, 'Bob', '2');

  // Incoming supergroup message reorders Lounge to top with unread count.
  const loungeMsg = server.device(bob).send(lounge, 'Lounge update');
  await user.see('.chatlist-chat .dialog-subtitle', 'Lounge update');
  await seeChatOrder(server, ['Lounge', 'Bob', 'Carol', 'Book club', 'Dave']);
  await seeChatUnread(server, 'Lounge', '1');

  // Editing top messages updates previews in place.
  server.device(bob).edit(alice, bobSecond.id, 'Edited Bob msg');
  await user.see('.chatlist-chat .dialog-subtitle', 'Edited Bob msg');
  server.device(bob).edit(lounge, loungeMsg.id, 'Edited lounge update');
  await user.see('.chatlist-chat .dialog-subtitle', 'Edited lounge update');

  // Deleting messages via updateDeleteMessages & updateDeleteChannelMessages reverts previews/counts and drops empty dialogs via getPeerDialogs.
  server.device(bob).delete([bobSecond.id]);
  await user.see('.chatlist-chat .dialog-subtitle', 'First from Bob');
  await seeChatUnread(server, 'Bob', '1');

  server.device(dave).delete([daveMsg.id]);
  await server.request('messages.getPeerDialogs');
  await user.gone('.chatlist-chat', 'Dave');

  world.deleteFromChannel(lounge.id, [loungeMsg.id]);
  await user.see('.chatlist-chat .dialog-subtitle', 'Lounge open');
  await seeChatUnread(server, 'Lounge', '');

  // Typing indicators in private chat and basic group, then cancel restores preview.
  sendTyping(world, bob, alice);
  await user.see('.chatlist-chat .dialog-subtitle .user-typing', 'typing');
  sendTyping(world, bob, alice, {cancel: true});
  await user.gone('.chatlist-chat .dialog-subtitle .user-typing');
  await user.see('.chatlist-chat .dialog-subtitle', 'First from Bob');
  expect(chatSubtitle('Bob')).toContain('First from Bob');

  sendTyping(world, carol, club);
  await user.see('.chatlist-chat .dialog-subtitle .user-typing', 'Carol');
  sendTyping(world, carol, club, {cancel: true});
  await user.gone('.chatlist-chat .dialog-subtitle .user-typing');
  await user.see('.chatlist-chat .dialog-subtitle', 'Club opening');

  // Outbox read updates from recipient (private + supergroup) turn sent ticks into read ticks.
  server.device(carol).read(alice);
  await seeChatStatus(server, 'Carol', 'read');

  server.device(carol).read(lounge);
  await seeChatStatus(server, 'Lounge', 'read');

  // Inbox read on another device clears Bob's unread count.
  server.device(alice).read(bob);
  await seeChatUnread(server, 'Bob', '');

  // Incoming supergroup message unread, then read locally via channels.readHistory.
  server.device(bob).send(lounge, 'Read me in Lounge');
  await user.see('.chatlist-chat .dialog-subtitle', 'Read me in Lounge');
  await seeChatUnread(server, 'Lounge', '1');
  await openChatByTitle(user, 'Lounge');
  await server.request('channels.readHistory');
  await seeChatUnread(server, 'Lounge', '');

  // Reading private chat locally sends messages.readHistory.
  server.device(bob).send(alice, 'Read me privately');
  await user.see('.chatlist-chat .dialog-subtitle', 'Read me privately');
  await seeChatUnread(server, 'Bob', '1');
  await openChatByTitle(user, 'Bob');
  await server.request('messages.readHistory');
  await seeChatUnread(server, 'Bob', '');

  // Renames via updateUserName and updateUser update row titles.
  renameUser(world, bob, {firstName: 'Robert', lastName: 'Stone'});
  await user.see('.chatlist-chat .user-title', 'Robert Stone');

  renameUser(world, carol, {firstName: 'Caroline', lastName: 'West'}, {viaUpdateUser: true});
  await user.see('.chatlist-chat .user-title', 'Caroline West');

  // Offline gap: messages sent while disconnected arrive via updates.getDifference and updates.getChannelDifference.
  server.disconnect();
  server.device(carol).send(alice, 'Missed while offline');
  server.device(bob).send(lounge, 'Missed in channel');
  server.reconnect();
  await server.request('updates.getDifference');
  await user.see('.chatlist-chat .dialog-subtitle', 'Missed while offline');
  await seeChatUnread(server, 'Caroline West', '1');

  world.publish(alice.id, {_: 'updateChannelTooLong', pFlags: {}, channel_id: lounge.id, pts: lounge.pts});
  await server.request('updates.getChannelDifference');
  await user.see('.chatlist-chat .dialog-subtitle', 'Missed in channel');
  await seeChatUnread(server, 'Lounge', '1');

  // Channel read on another device via updateReadChannelInbox.
  server.device(alice).read(lounge);
  await seeChatUnread(server, 'Lounge', '');

  // Kicked from private supergroup -> updates.getChannelDifference returns CHANNEL_PRIVATE.
  const seenDiffs = server.requestsOf('updates.getChannelDifference').length;
  kickFromChannel(world, lounge, alice);
  world.publish(alice.id, {_: 'updateChannelTooLong', pFlags: {}, channel_id: lounge.id, pts: lounge.pts + 1});
  const failedDiff = await server.request(
    'updates.getChannelDifference',
    (_params, req) => server.requestsOf('updates.getChannelDifference').indexOf(req) >= seenDiffs
  );
  expect(failedDiff.error.type).toBe('CHANNEL_PRIVATE');
  expect(chatRow('Lounge')).toBeDefined();
});
