import {boot} from '../app';
import {peerUser} from '../chat';
import {getIconContent} from '@components/icon';
import {TelegramServer} from '../../telegramApi/server';
import {until} from '../user';
import {paymentsWorld} from '../../telegramApi/world/payments';
import {
  addChannelWithMonoforum,
  monoforumThreadReadState,
  reorderSavedDialogPins,
  saveMessage
} from '../../telegramApi/world/saved';
import {
  chatRow,
  chatTitles,
  chooseChatMenu,
  expectUniqueTitles,
  giveViewportHeight,
  scrollList,
  seeChatPinned,
  seeChatUnread
} from './helpers';

it('uses Saved Messages sub-chats, browses channel direct messages with per-thread unread, and suggests/approves/rejects posts', async() => {
  giveViewportHeight(720);
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const carol = world.addUser({firstName: 'Carol', phone: '15550100003'});
  paymentsWorld(world).ledger(alice.id).starsBalance = 200n;
  paymentsWorld(world).ledger(bob.id).starsBalance = 200n;

  const designGroup = world.addSupergroup({title: 'Design Group', creator: bob, members: [alice]});
  world.send(bob.id, designGroup.peer, {text: 'Design update'});
  const oldSavedUsers = Array.from({length: 102}, (_, i) => world.addUser({
    firstName: `Archive Note ${String(i + 1).padStart(3, '0')}`,
    phone: `15550200${String(i).padStart(3, '0')}`
  }));
  const savedEntries = oldSavedUsers.map((user, i) =>
    saveMessage(world, alice.id, {savedPeer: peerUser(user), text: `Saved entry ${i + 1}`})
  );
  saveMessage(world, alice.id, {text: 'Personal note'});
  saveMessage(world, alice.id, {savedPeer: peerUser(bob), text: 'Saved from Bob'});
  saveMessage(world, alice.id, {savedPeer: designGroup.peer, text: 'Saved from group'});

  // Broadcast channel Alice subscribes to (owned by Carol) for suggesting a paid post.
  const {channel: creatorsChannel, monoforum: creatorsMono} = addChannelWithMonoforum(world, {
    title: 'Creators Digest',
    creator: carol,
    members: [alice, bob]
  });
  world.send(carol.id, creatorsChannel.peer, {text: 'Welcome to Creators Digest'});
  world.send(carol.id, creatorsMono.peer, {
    text: 'Ask us anything',
    savedPeerId: peerUser(alice)
  });

  const oldThreadUsers = Array.from({length: 22}, (_, i) => world.addUser({
    firstName: `Thread ${String(i + 1).padStart(2, '0')}`,
    phone: `15550300${String(i).padStart(3, '0')}`
  }));
  const {channel: aliceChannel, monoforum: aliceMono} = addChannelWithMonoforum(world, {
    title: 'Alice News',
    creator: alice,
    members: [bob, carol, ...oldThreadUsers]
  });
  const threadEntries = oldThreadUsers.map((u, i) => {
    const {message} = world.send(u.id, aliceMono.peer, {
      text: `Old direct thread ${i + 1}`,
      savedPeerId: peerUser(u)
    });
    monoforumThreadReadState(aliceMono, alice.id, peerUser(u)).readInbox = message.id;
    return message;
  });
  world.send(alice.id, aliceChannel.peer, {text: 'Alice News live'});
  const futureSchedule = world.now + 3600;
  world.send(bob.id, aliceMono.peer, {
    text: 'Offered featured post',
    savedPeerId: peerUser(bob),
    suggestedPost: {
      _: 'suggestedPost',
      pFlags: {},
      price: {_: 'starsAmount', amount: 25, nanos: 0},
      schedule_date: futureSchedule
    }
  });
  world.send(bob.id, aliceMono.peer, {
    text: 'Flexible time post',
    savedPeerId: peerUser(bob),
    suggestedPost: {
      _: 'suggestedPost',
      pFlags: {},
      price: {_: 'starsAmount', amount: 15, nanos: 0}
    }
  });
  world.send(carol.id, aliceMono.peer, {
    text: 'Hello admin',
    savedPeerId: peerUser(carol)
  });

  const {user} = await boot({server, accounts: [alice]});
  await user.see('.chatlist-chat .user-title', 'Saved Messages');

  // 1. Saved Messages: View as Chats -> shows separate sub-chats, supports pinning + pin sync + sub-chat history & send.
  await chooseChatMenu(server, user, 'Saved Messages', 'View as Chats');
  await server.request('messages.getSavedDialogs');
  await user.see('.shared-media-container .chatlist-chat .user-title', 'Bob');
  const savedContainer = document.querySelector('.shared-media-container');
  await user.see('.shared-media-container .chatlist-chat .user-title', 'Design Group');
  await user.see('.shared-media-container .chatlist-chat .user-title', 'My Notes');

  await chooseChatMenu(server, user, 'Bob', 'Pin', savedContainer);
  await server.request('messages.toggleSavedDialogPin');
  await seeChatPinned(server, 'Bob', true, savedContainer);

  reorderSavedDialogPins(world, alice.id, [designGroup.peer, peerUser(bob)]);
  await until(server, 'saved chat pin order', () =>
    chatTitles(savedContainer).slice(0, 3).join(', ') === 'Design Group, Bob, My Notes');

  expect(chatRow('Archive Note 001', savedContainer)).toBeUndefined();
  const savedScroll = savedContainer.querySelector('.scrollable-y');
  scrollList(savedScroll, 2000);
  await user.see('.shared-media-container .chatlist-chat .user-title', 'Archive Note 070');
  scrollList(savedScroll, 4000);
  await user.see('.shared-media-container .chatlist-chat .user-title', 'Archive Note 035');
  scrollList(savedScroll, 6000);
  await user.see('.shared-media-container .chatlist-chat .user-title', 'Archive Note 001');
  const savedPageReqs = server.requestsOf('messages.getSavedDialogs').filter((r) => !r.params.parent_peer);
  expect(savedPageReqs[1].params.offset_date).toBe(savedEntries.at(3 - savedPageReqs[0].params.limit).date);
  expectUniqueTitles(savedContainer);
  scrollList(savedScroll, 0);
  await user.see('.shared-media-container .chatlist-chat .user-title', 'Bob');

  // Syncing pinned saved dialogs when updatePinnedSavedDialogs omits order triggers messages.getPinnedSavedDialogs.
  world.publish(alice.id, {_: 'updatePinnedSavedDialogs', pFlags: {}});
  await server.request('messages.getPinnedSavedDialogs');

  await user.click('#column-left .shared-media-container .chatlist-chat .user-title', 'Bob');
  await server.request('messages.getSavedHistory');
  await user.see('.chat.active .bubble', 'Saved from Bob');
  await user.see('.chat.active .chat-input-plate', 'Open Chat');

  await user.click('#column-left .shared-media-container .chatlist-chat .user-title', 'My Notes');
  await user.see('.chat.active .bubble', 'Personal note');
  await user.type('.chat.active .input-message-input', 'Follow-up saved note');
  await user.press('.chat.active .input-message-input', 'Enter');
  await user.see('.chat.active .bubble', 'Follow-up saved note');

  await user.click('#column-left .shared-media-container .sidebar-close-button');
  await user.gone('#column-left .shared-media-container.active');

  // 2. Subscriber flow: open Creators Digest -> click Direct Messages button -> Suggest Post popup + send + BALANCE_TOO_LOW.
  await user.click(`.chatlist-chat[data-peer-id="${-creatorsChannel.id}"] .user-title`);
  await user.see('.chat.active .bubble', 'Welcome to Creators Digest');

  const directBtn = await until(server, 'direct messages button', () => [...document.querySelectorAll('.chat.active .chat-input-plate button:not(.hide)')]
  .find((btn) => btn.textContent.includes(getIconContent('comments'))));
  for(const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
    directBtn.dispatchEvent(new MouseEvent(type, {bubbles: true, cancelable: true, button: 0}));
  }
  await user.see('.chat.active .bubble', 'Ask us anything');

  const suggestBtn = await until(server, 'suggest post button', () => [...document.querySelectorAll('.chat.active button.btn-icon:not(.hide)')]
  .find((btn) => btn.textContent.includes(getIconContent('suggested'))));
  for(const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
    suggestBtn.dispatchEvent(new MouseEvent(type, {bubbles: true, cancelable: true, button: 0}));
  }
  await user.see('[data-testid="suggest-post-content"]');
  await until(server, 'suggest stars input focus', () => document.activeElement?.dataset?.testid === 'suggest-post-stars');

  // Validation: below minimum disables submit; above max clamps to 10000; set 25 + pick/clear/pick date & submit.
  await user.type('[data-testid="suggest-post-stars"]', '4');
  await user.see('.suggest-post-field.is-error');
  await user.see('.suggest-post-input[aria-invalid="true"]');
  await user.see('[data-testid="suggest-post-submit"][disabled]');

  await user.type('[data-testid="suggest-post-stars"]', '99999');
  expect(document.querySelector('[data-testid="suggest-post-stars"]').value).toBe('10000');

  await user.type('[data-testid="suggest-post-stars"]', '25');
  await user.see('.suggest-post-side-last', '~0.28$');
  await user.click('[data-testid="suggest-post-time"]');
  await user.see('[data-testid="date-picker-popup"]');
  await user.click('[data-testid="date-picker-confirm"]');
  await user.gone('[data-testid="date-picker-popup"]');
  await user.see('.suggest-post-clear-time');
  await user.click('.suggest-post-clear-time');
  await user.gone('.suggest-post-clear-time');
  await user.click('[data-testid="suggest-post-time"]');
  await user.see('[data-testid="date-picker-popup"]');
  await user.click('[data-testid="date-picker-confirm"]');
  await user.gone('[data-testid="date-picker-popup"]');

  await user.click('[data-testid="suggest-post-submit"]');
  await user.gone('[data-testid="suggest-post-content"]');

  await user.type('.chat.active .input-message-input', 'Check out our release!');
  await user.press('.chat.active .input-message-input', 'Enter');
  const suggestSendReq = await server.request('messages.sendMessage', (p) => !!p.suggested_post);
  expect(suggestSendReq.params.suggested_post.price.amount).toBe(25);
  expect(suggestSendReq.params.suggested_post.schedule_date).toBeGreaterThan(0);
  await user.see('.chat.active .bubble', 'Check out our release!');

  server.failNext('messages.sendMessage', 'BALANCE_TOO_LOW');
  await user.type('.chat.active .input-message-input', 'Over budget message');
  await user.press('.chat.active .input-message-input', 'Enter');
  await until(server, 'BALANCE_TOO_LOW on sendMessage', () => server.requestsOf('messages.sendMessage').some((r) => r.error?.type === 'BALANCE_TOO_LOW'));

  // 3. Admin flow: open Alice News direct messages (MonoforumTab) -> per-thread unread -> read -> approve & reject posts.
  const aliceMonoRow = document.querySelector(`#folders-container .chatlist-chat[data-peer-id="${-aliceMono.id}"]`);
  expect(aliceMonoRow).not.toBeNull();
  for(const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
    aliceMonoRow.dispatchEvent(new MouseEvent(type, {bubbles: true, cancelable: true, button: 0}));
  }
  const isChannelPage = (params) => params.parent_peer?.channel_id === aliceMono.id;
  const firstPage = await server.request('messages.getSavedDialogs', isChannelPage);
  await user.see('.topics-container .chatlist-chat .user-title', 'Bob');
  const monoContainer = document.querySelector('.topics-container');
  await seeChatUnread(server, 'Bob', '2', monoContainer);
  await seeChatUnread(server, 'Carol', '1', monoContainer);

  await user.click('.topics-container .chatlist-chat .user-title', 'Bob');
  await server.request('messages.getSavedHistory', (p) => !!p.parent_peer);
  await server.request('messages.readSavedHistory');
  await seeChatUnread(server, 'Bob', '', monoContainer);
  await seeChatUnread(server, 'Carol', '1', monoContainer);

  await user.see('.chat.active .bubble', 'Offered featured post');
  await user.see('.chat.active .bubble', '25');
  await user.see('.chat.active .bubble', 'Flexible time post');

  // Reject the first suggested post with a reason.
  const rejectBtn = [...document.querySelectorAll('.chat.active .bubble')]
  .find((b) => b.textContent.includes('Offered featured post'))
  .querySelector('.reply-markup-button');
  for(const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
    rejectBtn.dispatchEvent(new MouseEvent(type, {bubbles: true, cancelable: true, button: 0}));
  }
  await user.see('.suggested-post-popup');
  await user.type('.suggested-post-popup .input-field-input', 'Needs sources');
  await user.click('.suggested-post-popup button.btn-primary');
  const rejectReq = await server.request('messages.toggleSuggestedPostApproval', (p) => !!p.pFlags?.reject);
  expect(rejectReq.params.reject_comment).toBe('Needs sources');
  await user.gone('.suggested-post-popup');
  await user.see('.chat.active .bubble', 'Needs sources');

  // Accept the second suggested post (without pre-set time -> SuggestedPostAcceptWithTimePopup).
  const acceptBtn = [...[...document.querySelectorAll('.chat.active .bubble')]
  .find((b) => b.textContent.includes('Flexible time post'))
  .querySelectorAll('.reply-markup-button')].find((btn) => btn.textContent.includes('Accept'));
  for(const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
    acceptBtn.dispatchEvent(new MouseEvent(type, {bubbles: true, cancelable: true, button: 0}));
  }
  await user.see('.suggested-post-popup');
  await user.click('.suggested-post-popup button.btn-primary');
  const acceptReq = await server.request('messages.toggleSuggestedPostApproval', (p) => !p.pFlags?.reject);
  expect(acceptReq.params.msg_id).toBeGreaterThan(0);
  await user.gone('.suggested-post-popup');
  await user.see('.chat.active .bubble', 'published');

  // Live incoming message in Carol's thread updates unread counter via getSavedDialogsByID.
  world.send(carol.id, aliceMono.peer, {text: 'Second ping', savedPeerId: peerUser(carol)});
  await server.request('messages.getSavedDialogsByID');
  await seeChatUnread(server, 'Carol', '2', monoContainer);

  expect(chatRow('Thread 01', monoContainer)).toBeUndefined();
  scrollList(monoContainer.querySelector('.scrollable-y'), 1400);
  await user.see('.topics-container .chatlist-chat .user-title', 'Thread 01');
  const nextPage = await server.request('messages.getSavedDialogs', (params) => isChannelPage(params) && params.offset_id > 0);
  const lastThread = threadEntries.at(2 - firstPage.params.limit);
  expect(nextPage.params).toMatchObject({
    offset_id:   lastThread.id,
    offset_date: lastThread.date,
    offset_peer: {user_id: lastThread.fromId}
  });
  expectUniqueTitles(monoContainer);
});
