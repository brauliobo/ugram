import { wrapTopicIcon } from '@components/wrappers/messageActionTextNewUnsafe';
import backend from '@backend';
export function getRecentForumTopicsOwner(dialog) {
    return backend.model.dialog.isForumTopic(dialog) ? undefined : dialog.peerId;
}
const RECENT_TOPIC_LIMIT = 8;
export function projectRecentForumTopics(topics, getActivityDate = topic => topic.date) {
    const sorted = topics
        .filter((topic) => !backend.model.dialog.isHidden(topic))
        .map((topic) => ({
        source: topic,
        id: topic.id,
        title: topic.title,
        icon: backend.model.dialog.topicIcon(topic),
        unread: !!backend.model.dialog.unreadCount(topic),
        activityDate: getActivityDate(topic),
        pinned: backend.model.dialog.isPinned(topic)
    }))
        .sort((a, b) => b.activityDate - a.activityDate || b.id - a.id);
    const selected = sorted.slice(0, RECENT_TOPIC_LIMIT);
    sorted.forEach((topic) => {
        if (topic.pinned && !selected.some((selectedTopic) => selectedTopic.id === topic.id)) {
            selected.push(topic);
        }
    });
    return {
        topics: selected,
        key: selected.map((topic) => [
            topic.id,
            topic.title,
            topic.icon?.color,
            topic.icon?.emojiId,
            +topic.unread,
            topic.activityDate,
            +topic.pinned
        ].join(':')).join('|')
    };
}
export function getLatestRecentForumTopicId(recentTopics) {
    var _a;
    return (_a = recentTopics === null || recentTopics === void 0 ? void 0 : recentTopics.topics[0]) === null || _a === void 0 ? void 0 : _a.id;
}
export function getForumTopicNavigationTarget(explicitTopicId, recentTopics) {
    return explicitTopicId || getLatestRecentForumTopicId(recentTopics);
}
export function getClickedRecentForumTopicId(target, row) {
    if (!(target instanceof Element)) {
        return;
    }
    const topic = target.closest('.dialog-recent-topic');
    if (!topic || !row.contains(topic)) {
        return;
    }
    return +topic.dataset.topicId || undefined;
}
export function coordinateForumNavigation(options) {
    const recentTopicsPromise = options.twoPane ?
        Promise.resolve(options.getRecentTopics()) :
        undefined;
    const topicListPromise = Promise.resolve(options.openTopicList());
    const conversationPromise = recentTopicsPromise === null || recentTopicsPromise === void 0 ? void 0 : recentTopicsPromise.then((recentTopics) => {
        const target = getForumTopicNavigationTarget(options.explicitTopicId, recentTopics);
        return target === undefined ? undefined : options.openConversation(target);
    });
    return { topicListPromise, conversationPromise };
}
export async function renderRecentForumTopics(options) {
    if(!options.topics.length) {
        return;
    }
    const line = document.createElement('div');
    line.className = 'dialog-recent-topics';
    line.dataset.testid = 'dialog-recent-topics';
    line.dir = 'auto';
    const list = document.createElement('div');
    list.className = 'dialog-recent-topics-list';
    for(let i = 0; i < options.topics.length; ++i) {
        const topic = options.topics[i];
        const item = document.createElement('span');
        item.className = 'dialog-recent-topic';
        item.dataset.topicId = '' + topic.id;
        item.classList.toggle('is-latest', i === 0);
        item.classList.toggle('is-unread', topic.unread);
        const icon = await options.middleware(wrapTopicIcon({
            topic: topic.source,
            middleware: options.wrapMiddleware,
            onlyThumb: true
        }));
        if(!icon) {
            continue;
        }
        const title = document.createElement('span');
        title.className = 'dialog-recent-topic-title';
        title.textContent = topic.title;
        item.append(icon, title);
        list.append(item);
    }
    if(!list.childElementCount) {
        return;
    }
    line.append(list);
    return line;
}
