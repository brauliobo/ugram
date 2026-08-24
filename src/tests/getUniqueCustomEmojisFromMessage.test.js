import getUniqueCustomEmojisFromMessage from '@appManagers/utils/messages/getUniqueCustomEmojisFromMessage';
function customEmoji(documentId, offset = 0, length = 2) {
    return {
        _: 'messageEntityCustomEmoji',
        offset,
        length,
        document_id: documentId
    };
}
function textWithEntities(text, entities) {
    return { _: 'textWithEntities', text, entities };
}
function pollAnswer(text, option) {
    return { _: 'pollAnswer', text, option };
}
function makePollMessage(poll) {
    return {
        _: 'message',
        id: 1,
        peer_id: { _: 'peerUser', user_id: 1 },
        date: 0,
        message: '',
        pFlags: {},
        media: {
            _: 'messageMediaPoll',
            poll,
            results: { _: 'pollResults', pFlags: {} }
        }
    };
}
function todoItem(id, title) {
    return { _: 'todoItem', id, title };
}
function makeTodoMessage(todo) {
    return {
        _: 'message',
        id: 1,
        peer_id: { _: 'peerUser', user_id: 1 },
        date: 0,
        message: '',
        pFlags: {},
        media: {
            _: 'messageMediaToDo',
            todo
        }
    };
}
describe('getUniqueCustomEmojisFromMessage', () => {
    test('collects custom emoji from the message text entities', () => {
        const message = {
            _: 'message',
            id: 2,
            peer_id: { _: 'peerUser', user_id: 1 },
            date: 0,
            message: 'hi 🙂',
            entities: [customEmoji('333', 3)],
            pFlags: {}
        };
        expect(getUniqueCustomEmojisFromMessage(message)).toContain('333');
    });
    test('collects custom emoji from the poll QUESTION (regression)', () => {
        const message = makePollMessage({
            _: 'poll',
            id: '1',
            pFlags: {},
            question: textWithEntities('Q 🙂', [customEmoji('111')]),
            answers: [
                pollAnswer(textWithEntities('A', []), new Uint8Array([0]))
            ]
        });
        // The question's custom emoji (111) must be returned, not only the answers'.
        expect(getUniqueCustomEmojisFromMessage(message)).toContain('111');
    });
    test('collects custom emoji from poll answers', () => {
        const message = makePollMessage({
            _: 'poll',
            id: '1',
            pFlags: {},
            question: textWithEntities('Q', []),
            answers: [
                pollAnswer(textWithEntities('A 🙂', [customEmoji('200')]), new Uint8Array([0]))
            ]
        });
        expect(getUniqueCustomEmojisFromMessage(message)).toContain('200');
    });
    test('collects custom emoji from question AND answers, deduplicated', () => {
        const message = makePollMessage({
            _: 'poll',
            id: '1',
            pFlags: {},
            question: textWithEntities('Q 🙂', [customEmoji('111')]),
            answers: [
                pollAnswer(textWithEntities('A 🙂', [customEmoji('222')]), new Uint8Array([0])),
                pollAnswer(textWithEntities('B 🙂', [customEmoji('111')]), new Uint8Array([1]))
            ]
        });
        const result = getUniqueCustomEmojisFromMessage(message);
        expect(result).toContain('111');
        expect(result).toContain('222');
        // 111 appears in both question and an answer — must be deduplicated.
        expect(result.filter((id) => id === '111')).toHaveLength(1);
    });
    test('collects custom emoji from a to-do list title', () => {
        const message = makeTodoMessage({
            _: 'todoList',
            pFlags: {},
            title: textWithEntities('shopping 🙂', [customEmoji('300')]),
            list: []
        });
        expect(getUniqueCustomEmojisFromMessage(message)).toContain('300');
    });
    test('collects custom emoji from to-do list items', () => {
        const message = makeTodoMessage({
            _: 'todoList',
            pFlags: {},
            title: textWithEntities('shopping', []),
            list: [
                todoItem(1, textWithEntities('milk 🙂', [customEmoji('400')])),
                todoItem(2, textWithEntities('eggs 🙂', [customEmoji('500')]))
            ]
        });
        const result = getUniqueCustomEmojisFromMessage(message);
        expect(result).toContain('400');
        expect(result).toContain('500');
    });
    test('collects + dedups custom emoji across to-do title and items', () => {
        const message = makeTodoMessage({
            _: 'todoList',
            pFlags: {},
            title: textWithEntities('shopping 🙂', [customEmoji('600')]),
            list: [
                todoItem(1, textWithEntities('milk 🙂', [customEmoji('600')])),
                todoItem(2, textWithEntities('eggs 🙂', [customEmoji('700')]))
            ]
        });
        const result = getUniqueCustomEmojisFromMessage(message);
        expect(result).toContain('600');
        expect(result).toContain('700');
        // 600 appears in both title and an item — must be deduplicated.
        expect(result.filter((id) => id === '600')).toHaveLength(1);
    });
});
