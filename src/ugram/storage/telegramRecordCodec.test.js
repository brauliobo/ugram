import {describe, expect, test} from 'vitest';
import {
  computeDialogSignature,
  computeForumTopicSignature,
  computeFullPeerSignature,
  computeMessageSignature,
  computePeerSignature,
  createEmptySearchCounter,
  extractDialogIndexKey,
  patchOutboxMessageSnapshot
} from '@/ugram/storage/telegramRecordCodec';

describe('telegramRecordCodec byte-identical signatures and records', () => {
  test('computeDialogSignature matches legacy format exactly', () => {
    const dialog = {
      _: 'dialog',
      folder_id: 1,
      index_0: 100,
      index_1: 200,
      index_2: 150,
      top_message: 42,
      unread_count: 3,
      read_inbox_max_id: 39,
      read_outbox_max_id: 40,
      unread_mentions_count: 1,
      unread_reactions_count: 2,
      pFlags: {pinned: true, unread_mark: true},
      draft: {_: 'draftMessage', date: 1700000001, message: 'hello'},
      topMessage: {_: 'message', mid: 42, date: 1700000002, edit_date: 1700000003, message: 'world!'}
    };
    const indexKey = extractDialogIndexKey(dialog);
    expect(indexKey).toBe(200);
    expect(computeDialogSignature(dialog, indexKey)).toBe(
      '1|200|index_0=100,index_1=200,index_2=150|42|3|39|40|1|2|1|1|1700000001|5|42|1700000002|1700000003|6'
    );
  });

  test('computePeerSignature matches legacy format exactly', () => {
    const peer = {
      _: 'user',
      id: 7,
      access_hash: '999888',
      first_name: 'Alice',
      last_name: 'Smith',
      username: 'alice',
      photo: {_: 'userProfilePhoto', photo_id: '555'},
      status: {_: 'userStatusOffline', was_online: 1700000010},
      pFlags: {verified: true, premium: true}
    };
    expect(computePeerSignature(peer)).toBe(
      'user|999888|Alice|Smith||alice|555|userStatusOffline|1700000010||1|1'
    );
  });

  test('computeMessageSignature omits volatile counters and matches legacy format', () => {
    const msg = {
      _: 'message',
      date: 1700000100,
      edit_date: 1700000200,
      message: 'test',
      views: 999,
      forwards: 10,
      reactions: {results: [{count: 1}, {count: 2}]},
      media: {_: 'messageMediaPhoto'}
    };
    expect(computeMessageSignature(msg)).toBe(
      '1700000100|1700000200|4|2|messageMediaPhoto'
    );
  });

  test('computeFullPeerSignature matches legacy format exactly', () => {
    const fullPeer = {
      _: 'channelFull',
      about: 'bio',
      pinned_msg_id: 12,
      participants_count: 100,
      admins_count: 5,
      kicked_count: 2,
      banned_count: 1,
      folder_id: 0,
      chat_photo: {id: '777'},
      notify_settings: {mute_until: 2000000000, silent: true},
      read_inbox_max_id: 50,
      read_outbox_max_id: 51,
      unread_count: 4
    };
    expect(computeFullPeerSignature(fullPeer)).toBe(
      'channelFull|bio|12|100|5|2|1|0|777|2000000000|1|50|51|4'
    );
  });

  test('computeForumTopicSignature matches legacy format exactly', () => {
    const topic = {
      _: 'forumTopic',
      id: 9,
      title: 'General',
      icon_emoji_id: '123',
      icon_color: 6,
      top_message: 80,
      unread_count: 2,
      read_inbox_max_id: 78,
      read_outbox_max_id: 79,
      unread_mentions_count: 1,
      unread_reactions_count: 0,
      date: 1700000300,
      pFlags: {pinned: true, closed: false}
    };
    expect(computeForumTopicSignature(topic)).toBe(
      '9|General|123|6|80|2|78|79|1|0|1700000300|1|0'
    );
  });

  test('createEmptySearchCounter returns exact TL shape', () => {
    const filter = {_: 'inputMessagesFilterPhotos'};
    expect(createEmptySearchCounter(filter)).toEqual({
      _: 'messages.searchCounter',
      pFlags: {},
      filter,
      count: 0
    });
  });

  test('patchOutboxMessageSnapshot preserves exact snapshot mutation semantics', () => {
    const original = {
      _: 'message',
      message: 'old',
      pFlags: {out: true, invert_media: true},
      media: {_: 'messageMediaWebPage'}
    };
    const patched = patchOutboxMessageSnapshot(original, {
      text: 'new',
      entities: [{_: 'messageEntityBold', offset: 0, length: 3}],
      invertMedia: false,
      noWebPage: true
    });
    expect(patched).toEqual({
      _: 'message',
      message: 'new',
      entities: [{_: 'messageEntityBold', offset: 0, length: 3}],
      pFlags: {out: true}
    });
    // Does not mutate original object or original pFlags
    expect(original.pFlags.invert_media).toBe(true);
    expect(original.media).toEqual({_: 'messageMediaWebPage'});
  });
});
