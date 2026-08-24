import type {ForumTopic} from '@layer';
import {wrapTopicIcon} from '@components/wrappers/messageActionTextNewUnsafe';
import type {Middleware} from '@helpers/middleware';

type PromiseMiddleware = <T>(value: T) => T;

export type RecentForumTopic = {
  id: number,
  title: string,
  icon_color: number,
  icon_emoji_id?: string | number,
  unread: boolean,
  activityDate: number,
  pinned: boolean
};

export type RecentForumTopics = {
  topics: RecentForumTopic[],
  key: string
};

export function getRecentForumTopicsOwner(dialog: {_: string, peerId?: PeerId}) {
  return dialog._ === 'forumTopic' ? undefined : dialog.peerId;
}

const RECENT_TOPIC_LIMIT = 8;

export function projectRecentForumTopics(
  topics: readonly ForumTopic.forumTopic[],
  getActivityDate: (topic: ForumTopic.forumTopic) => number = topic => topic.date
): RecentForumTopics {
  const sorted = topics
  .filter((topic) => !topic.pFlags.hidden)
  .map((topic) => ({
    id: topic.id,
    title: topic.title,
    icon_color: topic.icon_color,
    icon_emoji_id: topic.icon_emoji_id,
    unread: !!topic.unread_count,
    activityDate: getActivityDate(topic),
    pinned: !!topic.pFlags.pinned
  }))
  .sort((a, b) => b.activityDate - a.activityDate || b.id - a.id);

  const selected = sorted.slice(0, RECENT_TOPIC_LIMIT);
  sorted.forEach((topic) => {
    if(topic.pinned && !selected.some((selectedTopic) => selectedTopic.id === topic.id)) {
      selected.push(topic);
    }
  });

  return {
    topics: selected,
    key: selected.map((topic) => [
      topic.id,
      topic.title,
      topic.icon_color,
      topic.icon_emoji_id,
      +topic.unread,
      topic.activityDate,
      +topic.pinned
    ].join(':')).join('|')
  };
}

export function getLatestRecentForumTopicId(recentTopics?: RecentForumTopics) {
  return recentTopics?.topics[0]?.id;
}

export function getForumTopicNavigationTarget(
  explicitTopicId: number | undefined,
  recentTopics?: RecentForumTopics
) {
  return explicitTopicId || getLatestRecentForumTopicId(recentTopics);
}

export async function renderRecentForumTopics(options: {
  topics: RecentForumTopic[],
  middleware: PromiseMiddleware,
  wrapMiddleware?: Middleware
}) {
  if(!options.topics.length) {
    return;
  }

  const line = document.createElement('div');
  line.className = 'dialog-recent-topics';
  line.dataset.testid = 'dialog-recent-topics';
  line.dir = 'auto';

  for(let i = 0; i < options.topics.length; ++i) {
    const topic = options.topics[i];
    if(i) {
      const separator = document.createElement('span');
      separator.className = 'dialog-recent-topics-separator';
      separator.textContent = ' · ';
      line.append(separator);
    }

    const item = document.createElement('span');
    item.className = 'dialog-recent-topic';
    item.dataset.topicId = '' + topic.id;
    item.classList.toggle('is-unread', topic.unread);

    const icon = await options.middleware(wrapTopicIcon({
      topic,
      middleware: options.wrapMiddleware
    }));
    if(!icon) {
      continue;
    }

    const title = document.createElement('span');
    title.className = 'dialog-recent-topic-title';
    title.textContent = topic.title;
    item.append(icon, title);
    line.append(item);
  }

  return line;
}
