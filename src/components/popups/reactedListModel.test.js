import {
  REACTED_LIST_ALL,
  REACTED_LIST_READ,
  appendUniqueReactedListRows,
  createReactedListTabs,
  findReactedListTabIndex,
  reactedListPageKey,
  reactedListReactionKey
} from '@components/popups/reactedListModel';

const fire = {_: 'reactionEmoji', emoticon: '🔥'};
const heart = {_: 'reactionCustomEmoji', document_id: 42};

describe('reacted list model', () => {
  it('orders read, all, and filtered reaction tabs with their counts', () => {
    const tabs = createReactedListTabs([
      {_: 'reactionCount', count: 3, reaction: fire},
      {_: 'reactionCount', count: 2, reaction: heart}
    ], 4);

    expect(tabs.map(({id, count}) => ({id, count}))).toEqual([
      {id: REACTED_LIST_READ, count: 4},
      {id: REACTED_LIST_ALL, count: 5},
      {id: 'emoji:🔥', count: 3},
      {id: 'custom:42', count: 2}
    ]);
    expect(findReactedListTabIndex(tabs, heart)).toBe(3);
  });

  it('falls back to the first available tab and represents a truly empty list', () => {
    expect(createReactedListTabs([], 0)).toEqual([]);
    expect(findReactedListTabIndex(createReactedListTabs([{count: 1, reaction: fire}]), heart)).toBe(0);
  });

  it('deduplicates overlapping pages without collapsing distinct reactions by one peer', () => {
    const rows = [{peerId: 10, reaction: fire}];
    const next = appendUniqueReactedListRows(rows, [
      {peerId: 10, reaction: fire},
      {peerId: 10, reaction: heart},
      {peerId: 11, reaction: undefined}
    ]);

    expect(next).toHaveLength(3);
    expect(next.map((row) => `${row.peerId}:${reactedListReactionKey(row.reaction)}`)).toEqual([
      '10:emoji:🔥',
      '10:custom:42',
      '11:read'
    ]);
  });

  it('gives the first page and every continuation offset a stable request identity', () => {
    expect(reactedListPageKey('all', undefined)).toBe('all:first');
    expect(reactedListPageKey('all', 'page-2')).toBe('all:page-2');
    expect(reactedListPageKey('emoji:🔥', 'page-2')).toBe('emoji:🔥:page-2');
  });
});
