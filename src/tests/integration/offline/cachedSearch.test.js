import {getIconContent} from '@components/icon';
import {boot} from '../app';
import {openChat, peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {emojiReaction, enableReactions, reactToMessage} from '../../telegramApi/world/reactions';

it('searches cached history and syncs the final offline reaction when reconnected', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const carol = world.addUser({firstName: 'Carol', phone: '15550100003'});
  server.device(carol).send(alice, 'Coffee tomorrow');
  const [note] = world.history(alice.id, peerUser(carol));
  const {available} = enableReactions(world, {reactions: ['👍'], top: ['👍'], defaultReaction: '👍'});
  const message = server.device(bob).send(alice, 'Café plans for Friday');
  reactToMessage(world, bob.id, peerUser(alice), message.id, [emojiReaction('👍')]);
  const [plans] = world.history(alice.id, peerUser(bob));
  server.device(bob).send(alice, 'See you there');
  const {user} = await boot({server, accounts: [alice]});

  const sticker = server.hold('upload.getFile', ({location}) => location.id === available[0].static_icon.id);
  await openChat(user, 'Bob');
  await user.see('.bubble.is-in', 'Café plans');
  await user.see('.bubble reaction-element');
  await server.request('messages.readHistory');
  await sticker.next();

  server.disconnect();
  await user.see('[data-testid="ugram-offline-banner"]');
  await user.see('.bubble reaction-element .reaction-sticker', '👍');
  await user.click('.bubble reaction-element');
  await user.see('.bubble reaction-element.is-chosen');
  await user.click('.bubble reaction-element.is-chosen');
  await user.gone('.bubble reaction-element.is-chosen');
  await user.click('.bubble reaction-element');
  await user.see('.bubble reaction-element.is-chosen');
  await user.see('[data-testid="ugram-outbox-pending-badge"]');

  await user.click('.chat.active .topbar .chat-utils .btn-icon', getIconContent('search'));
  await user.type('.chat-search-sidebar-tab .input-search-input', 'cafe');
  await user.see('.chat-search-sidebar-tab .topbar-search-result', 'Café plans for Friday');
  expect(server.requestsOf('messages.sendReaction')).toHaveLength(0);
  await user.click('#folders-container .chatlist-chat', 'Carol');
  await user.see('.chat.active .bubble.is-in', 'Coffee tomorrow');
  await user.gone(`#folders-container .chatlist-chat[data-peer-id="${carol.id}"] .dialog-subtitle-badge-unread.is-visible`);
  expect(server.requestsOf('messages.readHistory').some(({params}) => params.peer.user_id === carol.id)).toBe(false);

  server.reconnect();
  sticker.release();
  const {params} = await server.request('messages.sendReaction');
  expect(params.peer.user_id).toBe(bob.id);
  expect(params.msg_id).toBe(plans.id);
  expect(params.reaction).toEqual([emojiReaction('👍')]);
  const read = await server.request('messages.readHistory', (params) => params.peer.user_id === carol.id);
  expect(read.params.max_id).toBe(note.id);
  await user.gone('[data-testid="ugram-outbox-pending-badge"]');
  expect(server.requestsOf('messages.sendReaction')).toHaveLength(1);
});
