var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { describe, expect, it, vi } from 'vitest';
import { coordinateForumNavigation, getClickedRecentForumTopicId, getForumTopicNavigationTarget, getRecentForumTopicsOwner, getLatestRecentForumTopicId, projectRecentForumTopics, renderRecentForumTopics } from '@components/wrappers/recentForumTopics';
vi.mock('@components/wrappers/messageActionTextNewUnsafe', () => ({
    wrapTopicIcon: ({ topic }) => {
        const icon = document.createElement('span');
        icon.className = 'topic-icon';
        icon.dataset.topicId = '' + topic.id;
        return icon;
    }
}));
function topic(id, title, date, options = {}) {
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
        from_id: { _: 'peerUser', user_id: 1 },
        notify_settings: { _: 'peerNotifySettingsEmpty' },
        pFlags: {
            pinned: options.pinned,
            hidden: options.hidden
        }
    };
}
describe('recent forum topics', () => {
    it('assigns the topic strip to the parent forum row only', () => {
        const parentPeerId = 42;
        expect(getRecentForumTopicsOwner({ _: 'dialog', peerId: parentPeerId })).toBe(parentPeerId);
        expect(getRecentForumTopicsOwner({ _: 'forumTopic', peerId: parentPeerId })).toBeUndefined();
    });
    it('orders recent topics, keeps pinned topics, and skips hidden topics', () => {
        var _a;
        const topics = Array.from({ length: 10 }, (_, index) => topic(index + 1, 'Topic ' + (index + 1), index + 1, { pinned: index === 0 }));
        topics.push(topic(99, 'Hidden', 100, { hidden: true }));
        const projection = projectRecentForumTopics(topics);
        expect(projection.topics).toHaveLength(9);
        expect(projection.topics[0].id).toBe(10);
        expect((_a = projection.topics[projection.topics.length - 1]) === null || _a === void 0 ? void 0 : _a.id).toBe(1);
        expect(projection.topics.some(({ title }) => title === 'Hidden')).toBe(false);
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
    it('routes a clicked recent topic and ignores clicks outside the parent row', () => {
        const row = document.createElement('a');
        const topicElement = document.createElement('span');
        topicElement.className = 'dialog-recent-topic';
        topicElement.dataset.topicId = '42';
        const title = document.createElement('span');
        topicElement.append(title);
        row.append(topicElement);
        expect(getClickedRecentForumTopicId(title, row)).toBe(42);
        expect(getClickedRecentForumTopicId(document.createElement('span'), row)).toBeUndefined();
    });
    it('opens the cached conversation without waiting for topic-list loading', () => __awaiter(void 0, void 0, void 0, function* () {
        let finishTopicList;
        const topicListPromise = new Promise((resolve) => finishTopicList = resolve);
        const calls = [];
        const navigation = coordinateForumNavigation({
            explicitTopicId: undefined,
            twoPane: true,
            getRecentTopics: () => projectRecentForumTopics([
                topic(7, 'Latest', 20),
                topic(3, 'Older', 10)
            ]),
            openTopicList: () => topicListPromise,
            openConversation: (threadId) => calls.push(threadId)
        });
        yield navigation.conversationPromise;
        expect(calls).toEqual([7]);
        let topicListFinished = false;
        navigation.topicListPromise.then(() => topicListFinished = true);
        yield Promise.resolve();
        expect(topicListFinished).toBe(false);
        finishTopicList();
        yield navigation.topicListPromise;
    }));
    it('keeps forum-parent navigation list-only in one-pane layouts', async() => {
        const calls = [];
        const navigation = coordinateForumNavigation({
            explicitTopicId: 7,
            twoPane: false,
            getRecentTopics: () => {
                throw new Error('one-pane navigation must not resolve a conversation target');
            },
            openTopicList: () => calls.push('topics'),
            openConversation: () => calls.push('conversation')
        });
        await navigation.topicListPromise;
        expect(navigation.conversationPromise).toBeUndefined();
        expect(calls).toEqual(['topics']);
    });
    it('does not open an empty conversation pane when no recent topic exists', async() => {
        const calls = [];
        const navigation = coordinateForumNavigation({
            twoPane: true,
            getRecentTopics: () => ({topics: []}),
            openTopicList: () => calls.push('topics'),
            openConversation: () => calls.push('conversation')
        });
        await navigation.conversationPromise;
        expect(calls).toEqual(['topics']);
    });
    it('renders topic titles and unread state as a separate line', () => __awaiter(void 0, void 0, void 0, function* () {
        var _a;
        const projection = projectRecentForumTopics([
            topic(1, 'Announcements', 20, { unread: 2 }),
            topic(2, 'Chat Geral', 10)
        ]);
        const line = yield renderRecentForumTopics({
            topics: projection.topics,
            middleware: (value) => value
        });
        expect(line === null || line === void 0 ? void 0 : line.dataset.testid).toBe('dialog-recent-topics');
        expect(line === null || line === void 0 ? void 0 : line.textContent).toContain('Announcements');
        expect(line === null || line === void 0 ? void 0 : line.textContent).toContain('Chat Geral');
        expect((_a = line === null || line === void 0 ? void 0 : line.querySelector('.dialog-recent-topic.is-unread')) === null || _a === void 0 ? void 0 : _a.dataset.topicId).toBe('1');
        expect(line === null || line === void 0 ? void 0 : line.querySelectorAll('.dialog-recent-topic')).toHaveLength(2);
    }));
    it('returns no line for an empty cached topic list', () => __awaiter(void 0, void 0, void 0, function* () {
        yield expect(renderRecentForumTopics({
            topics: [],
            middleware: (value) => value
        })).resolves.toBeUndefined();
    }));
});
