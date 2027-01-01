import backend from '@backend';

export const REACTED_LIST_ALL = 'all';
export const REACTED_LIST_READ = 'read';

export function reactedListReactionKey(reaction) {
  if(!reaction) return 'read';
  if(backend.model.reaction.isEmoji(reaction)) return `emoji:${reaction.emoticon}`;
  if(backend.model.reaction.isCustomEmoji(reaction)) return `custom:${String(backend.model.media.customEmojiId(reaction))}`;
  return String(backend.model.reaction.kind(reaction));
}

export function reactedListPageKey(tabId, offset) {
  return `${tabId}:${offset === undefined ? 'first' : String(offset)}`;
}

export function createReactedListTabs(reactionCounts = [], readCount = 0) {
  const tabs = [];
  if(readCount > 0) {
    tabs.push({
      count: readCount,
      done: false,
      error: undefined,
      id: REACTED_LIST_READ,
      kind: REACTED_LIST_READ,
      loaded: false,
      loading: false,
      nextOffset: undefined,
      reaction: undefined,
      rows: []
    });
  }
  const allCount = reactionCounts.reduce((total, item) => total + item.count, 0);
  if(allCount > 0) {
    tabs.push({
      count: allCount,
      done: false,
      error: undefined,
      id: REACTED_LIST_ALL,
      kind: REACTED_LIST_ALL,
      loaded: false,
      loading: false,
      nextOffset: undefined,
      reaction: undefined,
      rows: []
    });
  }
  for(const reactionCount of reactionCounts) {
    tabs.push({
      count: reactionCount.count,
      done: false,
      error: undefined,
      id: reactedListReactionKey(reactionCount.reaction),
      kind: 'reaction',
      loaded: false,
      loading: false,
      nextOffset: undefined,
      reaction: reactionCount.reaction,
      rows: []
    });
  }
  return tabs;
}

export function findReactedListTabIndex(tabs, initialReaction) {
  if(!initialReaction) return 0;
  const index = tabs.findIndex((tab) => tab.reaction && backend.model.reaction.equals(tab.reaction, initialReaction));
  return index === -1 ? 0 : index;
}

export function appendUniqueReactedListRows(rows, incoming) {
  const keys = new Set(rows.map((row) => `${row.peerId}:${reactedListReactionKey(row.reaction)}`));
  const appended = [];
  for(const row of incoming) {
    const key = `${row.peerId}:${reactedListReactionKey(row.reaction)}`;
    if(keys.has(key)) continue;
    keys.add(key);
    appended.push(row);
  }
  return appended.length ? rows.concat(appended) : rows;
}
