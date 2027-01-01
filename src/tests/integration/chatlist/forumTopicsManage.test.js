import {boot} from '../app';
import {Reader} from '../../telegramApi/codec';
import {TelegramServer} from '../../telegramApi/server';
import {topicById} from '../../telegramApi/world/topics';
import {
  chatRow,
  chooseChatMenu,
  giveViewportHeight,
  seeChatOrder
} from './helpers';

it('creates, edits, pins, reorders, closes, restarts, hides, and deletes forum topics and handles errors', async() => {
  giveViewportHeight(720);
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const iconDoc = world.files.sticker('📢');
  world.defaultTopicIcons = [iconDoc];
  const forum = world.addSupergroup({title: 'Team Forum', creator: alice, members: [bob], forum: true});
  const plainChannel = world.addSupergroup({title: 'Temp Supergroup', creator: alice, members: [bob]});
  world.send(bob.id, plainChannel.peer, {text: 'Clear me'});

  // Connect Bob's client session so we verify channel topic updates are delivered to every client.
  const bobUpdates = [];
  server.authorize('bob-session', bob);
  server.connect({
    authKey: 'bob-session',
    dcId: 2,
    connectionType: 'client',
    send: (_id, bytes) => bobUpdates.push(new Reader(bytes).value('Updates', 'push'))
  });

  const {user} = await boot({server, accounts: [alice]});
  await user.click('.chatlist-chat .user-title', 'Team Forum');
  await user.see('.topics-container .chatlist-chat .user-title', 'General');
  const topicsContainer = document.querySelector('.topics-container');

  const createTopicFromUI = async(title, {colorHex, selectIcon = false} = {}) => {
    await user.click('.topics-container .sidebar-header .btn-menu-toggle');
    await user.click('.btn-menu.active .btn-menu-item', 'Create Topic');
    await user.see('[data-testid="edit-topic-tab"]');
    const saveBtn = document.querySelector('[data-testid="edit-topic-save"]');
    expect(saveBtn.classList.contains('hide')).toBe(true);
    if(colorHex) {
      await user.click(`[data-testid="edit-topic-color-${colorHex}"]`);
    }
    if(selectIcon) {
      await user.click(`[data-testid="edit-topic-icon-option-${iconDoc.id}"]`);
    }
    await user.type('[data-testid="edit-topic-name"]', title);
    await user.see('[data-testid="edit-topic-save"]:not(.hide)');
    await user.click('[data-testid="edit-topic-save"]');
    await user.gone('[data-testid="edit-topic-tab"]');
  };

  // Create three topics and verify service messages & multi-client delivery.
  await createTopicFromUI('Announcements', {colorHex: 'ffd67e'});
  const createdReq = await server.request('messages.createForumTopic', (p) => p.title === 'Announcements');
  expect(createdReq.params.icon_color).toBe(0xffd67e);
  await user.see('.topics-container .chatlist-chat .user-title', 'Announcements');
  await user.see('.chat.active .service-msg', 'Announcements');

  await createTopicFromUI('Roadmap', {selectIcon: true});
  const roadmapReq = await server.request('messages.createForumTopic', (p) => p.title === 'Roadmap');
  expect(String(roadmapReq.params.icon_emoji_id)).toBe(String(iconDoc.id));
  expect(server.requestsOf('messages.getStickerSet').some((r) => r.params.stickerset._ === 'inputStickerSetEmojiDefaultTopicIcons')).toBe(true);

  await createTopicFromUI('Releases');
  await user.see('.topics-container .chatlist-chat .user-title', 'Releases');
  expect(bobUpdates.some((u) => u.updates?.some((item) => item._ === 'updateNewChannelMessage' && item.message?.action?._ === 'messageActionTopicCreate'))).toBe(true);

  // CHAT_ADMIN_REQUIRED on createForumTopic surfaces an error toast without adding the topic.
  server.failNext('messages.createForumTopic', 'CHAT_ADMIN_REQUIRED');
  await user.click('.topics-container .sidebar-header .btn-menu-toggle');
  await user.click('.btn-menu.active .btn-menu-item', 'Create Topic');
  await user.see('[data-testid="edit-topic-tab"]');
  await user.type('[data-testid="edit-topic-name"]', 'Blocked Topic');
  await user.click('[data-testid="edit-topic-save"]');
  await server.request('messages.createForumTopic', (p) => p.title === 'Blocked Topic');
  await user.see('.toast.is-visible');
  await user.click('body');
  await user.gone('.toast.is-visible');
  await user.click('.sidebar-slider-item:has([data-testid="edit-topic-tab"]) .sidebar-close-button');
  await user.gone('[data-testid="edit-topic-tab"]');
  expect(chatRow('Blocked Topic', topicsContainer)).toBeUndefined();

  // Pin Roadmap and Announcements, then reorder pinned topics via keyboard on the reorder handle.
  await chooseChatMenu(server, user, 'Roadmap', 'Pin', topicsContainer);
  await server.request('messages.updatePinnedForumTopic');
  await user.see('.topics-container .chatlist-chat[data-topic-pinned="true"] .user-title', 'Roadmap');

  await chooseChatMenu(server, user, 'Announcements', 'Pin', topicsContainer);
  await seeChatOrder(server, ['Announcements', 'Roadmap', 'Releases', 'General'], topicsContainer);

  const roadmapRow = chatRow('Roadmap', topicsContainer);
  const handle = roadmapRow.querySelector('.forum-topic-reorder-handle');
  expect(handle).not.toBeNull();
  handle.focus();
  handle.dispatchEvent(new KeyboardEvent('keydown', {bubbles: true, cancelable: true, key: 'ArrowUp', code: 'ArrowUp'}));
  const reorderReq = await server.request('messages.reorderPinnedForumTopics');
  expect(reorderReq.params.pFlags.force).toBe(true);
  await seeChatOrder(server, ['Roadmap', 'Announcements', 'Releases', 'General'], topicsContainer);
  expect(bobUpdates.some((u) => u.updates?.some((item) => item._ === 'updatePinnedForumTopics'))).toBe(true);

  // Open Announcements, open Topic Info -> Edit Topic, change title & custom icon -> updates topic row and service message.
  await user.click('.topics-container .chatlist-chat .user-title', 'Announcements');
  await user.see('.chat.active .service-msg', 'Announcements');
  await user.click('.chat.active .chat-info');
  await user.see('#column-right .sidebar-header .transition-item button.btn-icon:not(.hide)');
  await user.click('#column-right .sidebar-header .transition-item button.btn-icon:not(.hide)');
  await user.see('#column-right [data-testid="edit-topic-tab"]');
  await user.click(`#column-right [data-testid="edit-topic-icon-option-${iconDoc.id}"]`);
  await user.type('#column-right [data-testid="edit-topic-name"]', 'Release Notes');
  await user.click('#column-right [data-testid="edit-topic-save"]');
  await user.gone('#column-right [data-testid="edit-topic-tab"]');
  const editReq = await server.request('messages.editForumTopic', (p) => p.title === 'Release Notes');
  expect(String(editReq.params.icon_emoji_id)).toBe(String(iconDoc.id));
  await user.see('.topics-container .chatlist-chat .user-title', 'Release Notes');
  await user.see('.chat.active .service-msg', 'Release Notes');

  // TOPIC_CLOSE_SEPARATELY when trying to close keeps the topic unlocked and surfaces an error.
  server.failNext('messages.editForumTopic', 'TOPIC_CLOSE_SEPARATELY');
  await chooseChatMenu(server, user, 'Release Notes', 'Close topic', topicsContainer);
  await server.request('messages.editForumTopic', (p) => p.closed === true);
  await user.see('.toast.is-visible');
  await user.click('body');
  await user.gone('.toast.is-visible');

  // Close and then Reopen Release Notes successfully.
  await chooseChatMenu(server, user, 'Release Notes', 'Close topic', topicsContainer);
  await user.see('.topics-container .chatlist-chat .sending-status-icon-premium_lock');
  await chooseChatMenu(server, user, 'Release Notes', 'Reopen topic', topicsContainer);
  await user.gone('.topics-container .chatlist-chat .sending-status-icon-premium_lock');

  // Delete Releases via context menu -> calls messages.deleteTopicHistory and removes it from list & server.
  const releasesTopic = [...forum.topics.values()].find((t) => t.title === 'Releases');
  await chooseChatMenu(server, user, 'Releases', 'Delete', topicsContainer);
  await user.click('.popup-delete-chat button', 'Delete');
  const deleteTopicReq = await server.request('messages.deleteTopicHistory');
  expect(deleteTopicReq.params.top_msg_id).toBe(releasesTopic.id);
  await user.gone('.topics-container .chatlist-chat .user-title', 'Releases');
  expect(topicById(forum, releasesTopic.id)).toBeUndefined();

  // Hide General topic from Edit Topic -> disappears from topic list & server marks hidden.
  await user.click('.topics-container .chatlist-chat .user-title', 'General');
  await user.see('.chat.active .service-msg', 'Channel created');
  await user.click('.chat.active .chat-info');
  await user.see('#column-right .sidebar-header .transition-item button.btn-icon:not(.hide)');
  await user.click('#column-right .sidebar-header .transition-item button.btn-icon:not(.hide)');
  await user.see('#column-right [data-testid="edit-topic-show-in-topics"]');
  await user.click('#column-right [data-testid="edit-topic-show-in-topics"]');
  await user.click('#column-right [data-testid="edit-topic-save"]');
  await user.gone('#column-right [data-testid="edit-topic-tab"]');
  const hideGeneralReq = await server.request('messages.editForumTopic', (p) => p.topic_id === 1 && p.hidden === true);
  expect(hideGeneralReq.params.hidden).toBe(true);
  await user.gone('.topics-container .chatlist-chat .user-title', 'General');
  expect(topicById(forum, 1).hidden).toBe(true);

  // Clear history on a regular supergroup chat -> calls channels.deleteHistory.
  await chooseChatMenu(server, user, 'Temp Supergroup', 'Clear history');
  await user.click('.popup button', 'Clear History');
  const deleteHistReq = await server.request('channels.deleteHistory');
  expect(deleteHistReq.params.channel.channel_id).toBe(plainChannel.id);

  expect(server.requestsOf('messages.createForumTopic').length).toBe(4);
  expect(server.requestsOf('messages.editForumTopic').length).toBeGreaterThanOrEqual(5);
});
