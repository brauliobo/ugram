import {describe, expect, it} from 'vitest';
import {
  getForumTopicDialogsOptions,
  normalizeForumTopicSearchQuery
} from '@components/autonomousDialogList/forumTopicSearch';

describe('forum topic search', () => {
  it('keeps the topic query on the manager-owned dialogs request', () => {
    expect(getForumTopicDialogsOptions({
      offsetIndex: 7,
      limit: 20,
      filterId: -42,
      skipMigrated: true
    }, 'release notes')).toEqual({
      offsetIndex: 7,
      limit: 20,
      filterId: -42,
      skipMigrated: true,
      query: 'release notes'
    });
  });

  it('normalizes topic queries before comparing or requesting them', () => {
    expect(normalizeForumTopicSearchQuery('  release notes  ')).toBe('release notes');
    expect(normalizeForumTopicSearchQuery('   ')).toBe('');
  });
});
