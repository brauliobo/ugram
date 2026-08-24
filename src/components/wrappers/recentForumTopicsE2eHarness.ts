import {wrapTopicIcon} from '@components/wrappers/messageActionTextNewUnsafe';
import {
  getRecentForumTopicsOwner,
  projectRecentForumTopics,
  renderRecentForumTopics
} from '@components/wrappers/recentForumTopics';

function createTopic(id: number, title: string, date: number, unread = 0) {
  return {
    _: 'forumTopic',
    id,
    title,
    date,
    icon_color: 0x6fb9f0,
    top_message: id * 10,
    read_inbox_max_id: 0,
    read_outbox_max_id: 0,
    unread_count: unread,
    unread_mentions_count: 0,
    unread_reactions_count: 0,
    unread_poll_votes_count: 0,
    from_id: {_:'peerUser', user_id: 1},
    notify_settings: {_:'peerNotifySettingsEmpty'},
    pFlags: {}
  } as any;
}

export async function mountRecentForumTopicsE2E() {
  const host = document.createElement('div');
  host.className = 'recent-forum-topics-e2e-host';
  document.body.append(host);
  const parentPeerId = 42 as unknown as PeerId;

  let topics = [
    createTopic(1, 'Announcements', 10, 1),
    createTopic(2, 'Chat Geral', 20),
    createTopic(3, 'Questions', 15)
  ];

  const render = async() => {
    const projection = projectRecentForumTopics(topics);
    const line = await renderRecentForumTopics({
      topics: projection.topics,
      middleware: <T>(value: T) => value
    });
    const parent = document.createElement('div');
    parent.dataset.testid = 'forum-parent-row';
    if(getRecentForumTopicsOwner({_:'dialog', peerId: parentPeerId})) {
      parent.append(line || document.createElement('span'));
    }

    const topicList = document.createElement('div');
    topicList.dataset.testid = 'forum-topic-list';
    for(const topic of projection.topics) {
      const row = document.createElement('div');
      row.dataset.testid = 'forum-topic-row';
      row.dataset.topicId = '' + topic.id;
      row.append(await wrapTopicIcon({topic}), topic.title);
      topicList.append(row);
    }

    host.replaceChildren(parent, topicList);
  };

  await render();

  const state = {
    async update(nextTopics: Array<{id: number, title: string, date: number, unread?: number}>) {
      topics = nextTopics.map((next) => createTopic(next.id, next.title, next.date, next.unread));
      await render();
    },
    destroy() {
      host.remove();
    }
  };

  (window as any).__recentForumTopicsE2E = state;
  return state;
}
