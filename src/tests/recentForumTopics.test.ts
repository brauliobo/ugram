import {describe, expect, it, vi} from 'vitest';
import {
  getForumTopicNavigationTarget,
  getRecentForumTopicsOwner,
  getLatestRecentForumTopicId,
  projectRecentForumTopics,
  renderRecentForumTopics
} from '@components/wrappers/recentForumTopics';

vi.mock('@components/wrappers/messageActionTextNewUnsafe', () => ({
  wrapTopicIcon: ({topic}: {topic: {id: number}}) => {
    const icon = document.createElement('span');
    icon.className = 'topic-icon';
    icon.dataset.topicId = '' + topic.id;
    return icon;
  }
}));

function topic(id: number, title: string, date: number, options: {unread?: number, pinned?: boolean, hidden?: boolean} = {}) {
  return {
    _: 'forumTopic',
    id,
    title,
    date,
    icon_color: 0x6fb9f0,
    top_message: id * 10,
    read_inbox_max_id: 0,
    read_outbox_max_id: 0,
    unread_count: options.unread || 0,
    unread_mentions_count: 0,
    unread_reactions_count: 0,
    unread_poll_votes_count: 0,
    from_id: {_:'peerUser', user_id: 1},
    notify_settings: {_:'peerNotifySettingsEmpty'},
    pFlags: {
      pinned: options.pinned,
      hidden: options.hidden
    }
  } as any;
}

describe('recent forum topics', () => {
  it('assigns the topic strip to the parent forum row only', () => {
    const parentPeerId = 42 as unknown as PeerId;

    expect(getRecentForumTopicsOwner({_:'dialog', peerId: parentPeerId})).toBe(parentPeerId);
    expect(getRecentForumTopicsOwner({_:'forumTopic', peerId: parentPeerId})).toBeUndefined();
  });

  it('orders recent topics, keeps pinned topics, and skips hidden topics', () => {
    const topics = Array.from({length: 10}, (_, index) => topic(
      index + 1,
      'Topic ' + (index + 1),
      index + 1,
      {pinned: index === 0}
    ));
    topics.push(topic(99, 'Hidden', 100, {hidden: true}));

    const projection = projectRecentForumTopics(topics);

    expect(projection.topics).toHaveLength(9);
    expect(projection.topics[0].id).toBe(10);
    expect(projection.topics[projection.topics.length - 1]?.id).toBe(1);
    expect(projection.topics.some(({title}) => title === 'Hidden')).toBe(false);
    expect(getLatestRecentForumTopicId(projection)).toBe(10);
  });

  it('preserves an explicitly selected topic over the latest topic', () => {
    const projection = projectRecentForumTopics([
      topic(1, 'Latest', 20),
      topic(2, 'Older', 10)
    ]);

    expect(getForumTopicNavigationTarget(2, projection)).toBe(2);
    expect(getForumTopicNavigationTarget(undefined, projection)).toBe(1);
  });

  it('renders topic titles and unread state as a separate line', async() => {
    const projection = projectRecentForumTopics([
      topic(1, 'Announcements', 20, {unread: 2}),
      topic(2, 'Chat Geral', 10)
    ]);
    const line = await renderRecentForumTopics({
      topics: projection.topics,
      middleware: <T>(value: T) => value
    });

    expect(line?.dataset.testid).toBe('dialog-recent-topics');
    expect(line?.textContent).toContain('Announcements');
    expect(line?.textContent).toContain('Chat Geral');
    expect((line?.querySelector('.dialog-recent-topic.is-unread') as HTMLElement)?.dataset.topicId).toBe('1');
    expect(line?.querySelectorAll('.dialog-recent-topic')).toHaveLength(2);
  });

  it('returns no line for an empty cached topic list', async() => {
    await expect(renderRecentForumTopics({
      topics: [],
      middleware: <T>(value: T) => value
    })).resolves.toBeUndefined();
  });
});
