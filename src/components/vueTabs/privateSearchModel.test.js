import { getPrivateSearchQuery, getPrivateSearchThreadId } from '@components/vueTabs/privateSearchModel';
describe('privateSearchModel', () => {
    it('normalizes optional search state for the legacy search primitive', () => {
        expect(getPrivateSearchQuery({ peerId: 1 })).toBe('');
        expect(getPrivateSearchThreadId({ peerId: 1 })).toBe(0);
        expect(getPrivateSearchQuery({ peerId: 1, query: 'hello' })).toBe('hello');
        expect(getPrivateSearchThreadId({ peerId: 1, threadId: 7 })).toBe(7);
    });
});
