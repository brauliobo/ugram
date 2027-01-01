import {all, until} from '../user';
import {boot} from '../app';
import {chooseInMessageMenu, openChat} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {addTopic} from '../../telegramApi/world/topics';
import {pinMessage} from '../../telegramApi/world/pins';

function giveChatViewportRects() {
  const original = HTMLElement.prototype.getBoundingClientRect;
  HTMLElement.prototype.getBoundingClientRect = function() {
    if(this.isConnected && this.closest('.chat.active')) {
      if(this.classList.contains('scrollable') && this.closest('.bubbles')) {
        return {top: 0, left: 0, right: 800, bottom: 720, width: 800, height: 720, x: 0, y: 0, toJSON() {}};
      }
      if(this.classList.contains('bubble') && !this.classList.contains('is-date')) {
        return {top: 100, left: 0, right: 400, bottom: 140, width: 400, height: 40, x: 0, y: 100, toJSON() {}};
      }
    }
    return original.call(this);
  };
  onTestFinished(() => {
    HTMLElement.prototype.getBoundingClientRect = original;
  });
}

it('pins messages, steps through pinned ones, opens pinned list, and unpins all (M08)', async() => {
  giveChatViewportRects();
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});

  const lounge = server.world.addSupergroup({title: 'Pinned Lounge', creator: alice, members: [bob]});
  server.world.send(alice.id, lounge.peer, {text: 'First notice'});
  server.world.send(alice.id, lounge.peer, {text: 'Second notice'});
  server.world.send(bob.id, lounge.peer, {text: 'Latest chatter'});

  const forum = server.world.addSupergroup({title: 'Forum Pins', creator: alice, members: [bob], forum: true});
  const topicPin = server.world.send(alice.id, forum.peer, {text: 'General announcement'}).message;
  pinMessage(server.world, alice.id, forum.peer, topicPin.id);
  const casualTopic = addTopic(server.world, forum, {title: 'Casual', creator: alice});
  server.world.send(alice.id, forum.peer, {text: 'Casual talk', topicId: casualTopic.id});

  const {user} = await boot({server, accounts: [alice]});

  // 1. Open Pinned Lounge, pin two messages sequentially, and verify the pinned bar updates.
  await openChat(user, 'Pinned Lounge');
  await user.see('.bubble .translatable-message', 'First notice');

  await chooseInMessageMenu(user, 'First notice', 'Pin');
  await user.see('.popup-peer.active button', 'Pin');
  await user.click('.popup-peer.active button', 'Pin');
  await user.gone('.popup-peer.active');
  await until(server, 'first pin request', () => server.requestsOf('messages.updatePinnedMessage').length === 1);
  await user.see('.pinned-message:not(.hide) .pinned-message-subtitle', 'First notice');

  await chooseInMessageMenu(user, 'Second notice', 'Pin');
  await user.see('.popup-peer.active button', 'Pin');
  await user.click('.popup-peer.active button', 'Pin');
  await user.gone('.popup-peer.active');
  await until(server, 'second pin request', () => server.requestsOf('messages.updatePinnedMessage').length === 2);
  await user.see('.pinned-message.is-many:not(.hide) .pinned-message-subtitle', 'First notice');
  await user.see('.pinned-message.is-many:not(.hide) .animated-counter:not(.is-last)');

  // 2. Click the pinned bar to step from #1 (First notice) up to #2 (Second notice) and back to #1.
  await user.click('.pinned-message:not(.hide) .pinned-message-wrapper');
  await user.see('.pinned-message.is-many:not(.hide) .animated-counter.is-last');
  await user.see('.pinned-message:not(.hide) .pinned-message-subtitle', 'Second notice');
  await user.click('.pinned-message:not(.hide) .pinned-message-wrapper');
  await user.see('.pinned-message.is-many:not(.hide) .animated-counter:not(.is-last)');
  await user.see('.pinned-message:not(.hide) .pinned-message-subtitle', 'First notice');

  // 3. Open the Pinned Messages view from the pinned bar menu and verify the live count and items.
  await user.click('.pinned-message:not(.hide) .pinned-message-menu');
  await user.click('.btn-menu.active .btn-menu-item', 'Pinned Messages');
  await user.see('.chat.active .topbar', '2 Pinned Messages');
  await user.see('.chat.active .bubble .translatable-message', 'First notice');
  await user.see('.chat.active .bubble .translatable-message', 'Second notice');

  // 4. Unpin All Messages from the pinned view bottom plate.
  await user.click('.chat.active .chat-input-plate-button', 'Unpin All Messages');
  await user.see('.popup-peer.active button', 'Unpin');
  await user.click('.popup-peer.active button', 'Unpin');
  await user.gone('.popup-peer.active');
  await until(server, 'unpinAllMessages request', () => server.requestsOf('messages.unpinAllMessages').length === 1);
  await user.see('.pinned-message.hide');
  expect(server.world.history(alice.id, lounge.peer).some((m) => m.pinned)).toBe(false);

  // 5. Same-peer topic switching updates the pinned bar per topic (pinned in General, absent in Casual).
  await user.click('.chatlist-chat', 'Forum Pins');
  await user.see('.chatlist-chat[data-thread-id]', 'General');
  await user.click('.chatlist-chat[data-thread-id]', 'General');
  await user.see('.pinned-message:not(.hide) .pinned-message-subtitle', 'General announcement');

  await user.click('.chatlist-chat[data-thread-id]', 'Casual');
  await user.see('.chat.active .bubble .translatable-message', 'Casual talk');
  await user.gone('.chat.active .pinned-message:not(.hide)');
});
