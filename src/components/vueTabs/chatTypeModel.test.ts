import {
  getChatTypeChanges,
  hasChatTypeChanges,
  isJoinRequestVisible,
  normalizeChatTypeUsername
} from '@components/vueTabs/chatTypeModel';

const original = {
  visibility: 'private' as const,
  username: '',
  joinToSend: false,
  joinRequest: false,
  noForwards: false
};

describe('chatTypeModel', () => {
  it('isolates visibility, approval, and forwarding changes', () => {
    const changes = getChatTypeChanges({
      ...original,
      visibility: 'public',
      username: 'news',
      joinRequest: true,
      noForwards: true
    }, original);

    expect(changes).toEqual({privacy: true, joinToSend: false, joinRequest: true, noForwards: true});
    expect(hasChatTypeChanges({...original}, original)).toBe(false);
    expect(hasChatTypeChanges({...original, joinToSend: true}, original)).toBe(true);
  });

  it('matches the join-request visibility rules', () => {
    expect(isJoinRequestVisible(true, undefined, 'private', false)).toBe(true);
    expect(isJoinRequestVisible(false, 12, 'public', false)).toBe(false);
    expect(isJoinRequestVisible(false, 12, 'public', true)).toBe(true);
    expect(isJoinRequestVisible(false, undefined, 'public', false)).toBe(true);
    expect(isJoinRequestVisible(false, undefined, 'private', false)).toBe(false);
  });

  it('normalizes the username input head', () => {
    expect(normalizeChatTypeUsername('t.me/news')).toBe('news');
    expect(normalizeChatTypeUsername('news')).toBe('news');
  });
});
