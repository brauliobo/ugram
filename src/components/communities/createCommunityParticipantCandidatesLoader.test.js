import {describe, expect, it, vi} from 'vitest';
import createCommunityParticipantCandidatesLoader from '@components/communities/createCommunityParticipantCandidatesLoader';
import {mockBackend} from '@/tests/helpers/mockBackend';

describe('createCommunityParticipantCandidatesLoader', () => {
  it('calls backend.communities.getParticipantCandidates, pages via nextOffset, and resets on query change', async() => {
    const getParticipantCandidates = vi.fn()
      .mockResolvedValueOnce({
        participantIds: [11, 12],
        nextOffset: {contacts: 2, recent: 0},
        isEnd: false
      })
      .mockResolvedValueOnce({
        participantIds: [13],
        nextOffset: {contacts: 3, recent: 1},
        isEnd: true
      })
      .mockResolvedValueOnce({
        participantIds: [21],
        nextOffset: {contacts: 1, recent: 0},
        isEnd: true
      });
    mockBackend({
      communities: {getParticipantCandidates}
    });

    const load = createCommunityParticipantCandidatesLoader({
      communityId: 77,
      limit: 50,
      kind: 'ban'
    });

    const first = await load('', () => true);
    expect(first).toEqual({result: [11, 12], isEnd: false});
    expect(getParticipantCandidates).toHaveBeenNthCalledWith(1, {
      communityId: 77,
      query: '',
      offset: {contacts: 0, recent: 0},
      limit: 50,
      kind: 'ban'
    });

    const second = await load('', () => true);
    expect(second).toEqual({result: [13], isEnd: true});
    expect(getParticipantCandidates).toHaveBeenNthCalledWith(2, {
      communityId: 77,
      query: '',
      offset: {contacts: 2, recent: 0},
      limit: 50,
      kind: 'ban'
    });

    const searched = await load('alice', () => true);
    expect(searched).toEqual({result: [21], isEnd: true});
    expect(getParticipantCandidates).toHaveBeenNthCalledWith(3, {
      communityId: 77,
      query: 'alice',
      offset: {contacts: 0, recent: 0},
      limit: 50,
      kind: 'ban'
    });
  });

  it('drops stale results when middleware is invalidated', async() => {
    const getParticipantCandidates = vi.fn().mockResolvedValue({
      participantIds: [99],
      nextOffset: {contacts: 1, recent: 0},
      isEnd: true
    });
    mockBackend({
      communities: {getParticipantCandidates}
    });

    const load = createCommunityParticipantCandidatesLoader({
      communityId: 77,
      limit: 20
    });

    const res = await load('bob', () => false);
    expect(res).toBeUndefined();
    expect(getParticipantCandidates).toHaveBeenCalledWith({
      communityId: 77,
      query: 'bob',
      offset: {contacts: 0, recent: 0},
      limit: 20
    });
  });
});
