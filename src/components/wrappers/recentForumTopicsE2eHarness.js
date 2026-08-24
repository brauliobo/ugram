var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { wrapTopicIcon } from '@components/wrappers/messageActionTextNewUnsafe';
import { getRecentForumTopicsOwner, projectRecentForumTopics, renderRecentForumTopics } from '@components/wrappers/recentForumTopics';
function createTopic(id, title, date, unread = 0) {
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
        from_id: { _: 'peerUser', user_id: 1 },
        notify_settings: { _: 'peerNotifySettingsEmpty' },
        pFlags: {}
    };
}
export function mountRecentForumTopicsE2E() {
    return __awaiter(this, void 0, void 0, function* () {
        const host = document.createElement('div');
        host.className = 'recent-forum-topics-e2e-host';
        document.body.append(host);
        const parentPeerId = 42;
        let topics = [
            createTopic(1, 'Announcements', 10, 1),
            createTopic(2, 'Chat Geral', 20),
            createTopic(3, 'Questions', 15)
        ];
        const render = () => __awaiter(this, void 0, void 0, function* () {
            const projection = projectRecentForumTopics(topics);
            const line = yield renderRecentForumTopics({
                topics: projection.topics,
                middleware: (value) => value
            });
            const parent = document.createElement('div');
            parent.dataset.testid = 'forum-parent-row';
            if (getRecentForumTopicsOwner({ _: 'dialog', peerId: parentPeerId })) {
                parent.append(line || document.createElement('span'));
            }
            const topicList = document.createElement('div');
            topicList.dataset.testid = 'forum-topic-list';
            for (const topic of projection.topics) {
                const row = document.createElement('div');
                row.dataset.testid = 'forum-topic-row';
                row.dataset.topicId = '' + topic.id;
                row.append(yield wrapTopicIcon({ topic }), topic.title);
                topicList.append(row);
            }
            host.replaceChildren(parent, topicList);
        });
        yield render();
        const state = {
            update(nextTopics) {
                return __awaiter(this, void 0, void 0, function* () {
                    topics = nextTopics.map((next) => createTopic(next.id, next.title, next.date, next.unread));
                    yield render();
                });
            },
            destroy() {
                host.remove();
            }
        };
        window.__recentForumTopicsE2E = state;
        return state;
    });
}
