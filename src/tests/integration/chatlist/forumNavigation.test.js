import {boot} from '../app';
import {TelegramServer} from '../../telegramApi/server';
import {
  addTopic,
  editTopic,
  reorderPinnedTopics,
  setTopicPinned,
  topicById
} from '../../telegramApi/world/topics';
import {
  chatRow,
  chatTitles,
  giveViewportHeight,
  scrollList,
  seeChatUnread
} from './helpers';

it('opens a forum via recent-topic strip, scrolls past 100 topics, searches topics, and applies live topic updates', async() => {
  giveViewportHeight(720);
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const forum = world.addSupergroup({title: 'Tech Forum', creator: alice, members: [bob], forum: true});

  // Hide General so recent-topic strip skips hidden topics, and create 106 topics so page 2 paginates by offset_topic.
  editTopic(world, forum, alice.id, 1, {hidden: true});
  const topics = [];
  for(let i = 1; i <= 106; ++i) {
    const label = `Topic ${String(i).padStart(3, '0')}`;
    const {topic} = addTopic(world, forum, {title: label, creator: alice});
    const {message} = world.send(bob.id, forum.peer, {text: `Hello in ${label}`, topicId: topic.id});
    if(i <= 104) {
      topic.reads.set(alice.id, message.id);
    }
    topics.push(topic);
  }
  world.send(bob.id, forum.peer, {text: 'Second unread in Topic 106', topicId: topics[105].id});
  const topic104 = topics[103];
  const topic105 = topics[104];
  const topic106 = topics[105];
  // Pin Topic 104 so pinned retention keeps it in both the recent strip and top of topic list.
  setTopicPinned(world, forum, topic104.id, true, {notify: false});

  const {user} = await boot({server, accounts: [alice]});
  await user.see('.chatlist-chat .user-title', 'Tech Forum');
  await seeChatUnread(server, 'Tech Forum', '2');

  // Recent-topic strip appears on the parent forum row, showing unread state on Topic 106 & 105 (not Topic 104) and skipping hidden General.
  await user.see('[data-testid="dialog-recent-topics"] .dialog-recent-topic', 'Topic 106');
  const recentStrip = document.querySelector('[data-testid="dialog-recent-topics"]');
  const recentItems = [...recentStrip.querySelectorAll('.dialog-recent-topic')];
  expect(recentItems.some((el) => el.textContent.includes('General'))).toBe(false);
  expect(recentItems.some((el) => el.textContent.includes('Topic 104'))).toBe(true);
  expect(recentItems.find((el) => el.textContent.includes('Topic 106'))?.classList.contains('is-latest')).toBe(true);
  expect(recentItems.find((el) => el.textContent.includes('Topic 105'))?.classList.contains('is-latest')).toBe(false);
  expect(recentItems.find((el) => el.textContent.includes('Topic 105'))?.classList.contains('is-unread')).toBe(true);
  expect(recentItems.find((el) => el.textContent.includes('Topic 104'))?.classList.contains('is-unread')).toBe(false);

  // Clicking a recent-topic pill opens the topic list drawer AND opens that topic directly, clearing its unread count via messages.readDiscussion.
  const pill105 = recentItems.find((el) => el.textContent.includes('Topic 105'));
  await user.click(`[data-testid="dialog-recent-topics"] .dialog-recent-topic[data-topic-id="${pill105.dataset.topicId}"]`);
  await user.see('.topics-container .chatlist-chat .user-title', 'Topic 106');
  await user.see('.chat.active .bubble', 'Hello in Topic 105');

  const readDisc = await server.request('messages.readDiscussion');
  expect(readDisc.params.msg_id).toBe(topic105.id);
  const pinnedSearch = await server.request('messages.search', (params) => !!params.top_msg_id);
  expect(pinnedSearch.params.top_msg_id).toBe(topic105.id);

  const topicsContainer = document.querySelector('.topics-container');
  expect(topicsContainer.querySelector('[data-testid="dialog-recent-topics"]')).toBeNull();
  await seeChatUnread(server, 'Topic 106', '2', topicsContainer);
  await seeChatUnread(server, 'Topic 105', '', topicsContainer);
  await seeChatUnread(server, 'Tech Forum', '1');

  // Topic 001 (beyond 100) is not mounted before scrolling.
  expect(chatRow('Topic 001', topicsContainer)).toBeUndefined();
  const initialTopicReqs = server.requestsOf('messages.getForumTopics').filter((r) => !r.params.q);
  expect(initialTopicReqs.length).toBeGreaterThanOrEqual(1);

  // Search topics (with surrounding whitespace) via server getForumTopics before all pages load, then clear with whitespace-only query.
  await user.type('.topics-container .forum-topic-search .input-field-input', '  Topic 042  ');
  await server.request('messages.getForumTopics', (params) => params.q === 'Topic 042');
  await user.see('.topics-container .chatlist-chat .user-title', 'Topic 042');
  expect(chatTitles(topicsContainer)).toEqual(['Topic 042']);

  await user.type('.topics-container .forum-topic-search .input-field-input', '   ');
  await user.see('.topics-container .chatlist-chat .user-title', 'Topic 106');

  // Scroll the topic list down to fetch page 2 via offset_topic (continuing from the last topic of page 1).
  const topicScroll = topicsContainer.querySelector('.scrollable-y');
  scrollList(topicScroll, 2400);
  await user.see('.topics-container .chatlist-chat .user-title', 'Topic 065');
  scrollList(topicScroll, 4800);
  await user.see('.topics-container .chatlist-chat .user-title', 'Topic 030');
  scrollList(topicScroll, 6800);
  await user.see('.topics-container .chatlist-chat .user-title', 'Topic 001');

  const pagedReqs = server.requestsOf('messages.getForumTopics').filter((r) => !r.params.q && r.params.offset_topic > 0);
  expect(pagedReqs.length).toBeGreaterThanOrEqual(1);
  expect(pagedReqs[0].params.offset_topic).toBeGreaterThan(0);

  // Pin another topic via updatePinnedForumTopic and reorder pinned topics via updatePinnedForumTopics.
  scrollList(topicScroll, 0);
  setTopicPinned(world, forum, topic105.id, true);
  await user.see('.topics-container .chatlist-chat[data-topic-pinned="true"] .user-title', 'Topic 105');

  reorderPinnedTopics(world, forum, [topic104.id, topic105.id]);
  const pinnedRows = () => [...topicsContainer.querySelectorAll('.chatlist-chat[data-topic-pinned="true"]')]
  .sort((a, b) => (Number.parseFloat(a.style?.top) || 0) - (Number.parseFloat(b.style?.top) || 0))
  .map((row) => (row.querySelector('.user-title .peer-title-inner') || row.querySelector('.user-title')).textContent.trim());
  await expect.poll(() => pinnedRows()).toEqual(['Topic 104', 'Topic 105']);

  // New message from Bob in Topic 104 makes it unread and moves the latest-topic highlight to Topic 104; readDiscussion from another device clears it via updateReadChannelDiscussionInbox.
  const msg104 = server.device(bob).send(forum, 'Ping in pinned 104', {topicId: topic104.id});
  await seeChatUnread(server, 'Topic 104', '1', topicsContainer);
  await expect.poll(() => document.querySelector('[data-testid="dialog-recent-topics"] .dialog-recent-topic.is-latest')?.textContent?.trim()).toContain('Topic 104');
  topicById(forum, topic104.id).reads.set(alice.id, msg104.id);
  world.publish(alice.id, {
    _: 'updateReadChannelDiscussionInbox',
    pFlags: {},
    channel_id: forum.id,
    top_msg_id: topic104.id,
    read_max_id: msg104.id
  });
  await seeChatUnread(server, 'Topic 104', '', topicsContainer);

  // Turning off forum mode on the channel (updateChannel) closes the forum topic drawer cleanly.
  forum.forum = false;
  world.publish(alice.id, {_: 'updateChannel', channel_id: forum.id});
  await user.gone('.topics-container.is-visible');
});
