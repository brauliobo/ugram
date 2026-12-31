import {afterEach, describe, expect, it} from 'vitest';
import '@helpers/peerIdPolyfill';
import {
  LOCAL_CACHE_DB_PREFIX,
  LOCAL_CACHE_SCHEMA_VERSION,
  LocalCacheDb,
  normalizeCacheRecord,
  resetLocalCacheDbInstances
} from '@/ugram/storage/localCacheDb';
import {
  computeSearchCountersFromMessages,
  extractSearchTokens,
  matchesLocalSearch
} from '@/ugram/storage/localSearch';
import {handleLocalCacheWorkerMessage} from '@/ugram/storage/localCache.worker';
import {validateRecordCodec} from '@/ugram/storage/recordCodec';
import {OfflineOutbox} from '@/ugram/storage/offlineOutbox';
import {isOfflineError} from '@lib/mtproto/offlineError';
import {telegramRecordCodec} from '@/backends/telegram/storage/recordCodec';

function createMemoryDriver(name = 'mem') {
  const tables = {
    dialogs: new Map(),
    peers: new Map(),
    messages: new Map(),
    meta: new Map(),
    fullPeers: new Map(),
    forumTopics: new Map()
  };
  return {
    name,
    async get(table, key) { return tables[table].get(key); },
    async getAll(table) { return Array.from(tables[table].values()); },
    async put(table, record) {
      const keyField = table === 'dialogs' || table === 'peers' || table === 'fullPeers' ? 'peer_id' : 'key';
      tables[table].set(record[keyField], record);
    },
    async putMany(table, records) {
      for(const r of records) await this.put(table, r);
    },
    async delete(table, key) { tables[table].delete(key); },
    async deleteMany(table, keys) { for(const k of keys) tables[table].delete(k); },
    async clear(table) { tables[table].clear(); },
    async query(table, opts) {
      const rows = Array.from(tables[table].values());
      if(!opts?.where) return rows;
      return rows.filter((r) => Object.entries(opts.where).every(([k, v]) => r[k] === v));
    },
    async close() {}
  };
}

afterEach(async() => {
  await resetLocalCacheDbInstances();
});

describe('local cache recordCodec contract (provider-neutral)', () => {
  it('requires an explicit codec on every DB, outbox, and worker init with no global fallback', async() => {
    expect(() => new LocalCacheDb({driver: createMemoryDriver()})).toThrow(/Record codec is required/);
    expect(() => new OfflineOutbox({accountNumber: 1})).toThrow(/Record codec is required/);
    expect(() => validateRecordCodec({})).toThrow(/missing methods/);

    const uninitRes = await handleLocalCacheWorkerMessage({
      id: 1,
      type: 'clear',
      accountNumber: 99
    });
    expect(uninitRes.ok).toBe(false);
    expect(uninitRes.error).toMatch(/Record codec is required/);
  });

  it('runs two LocalCacheDb instances concurrently with two different codecs without cross-talk', async() => {
    const customCodec = validateRecordCodec({
      extractDialogIndexKey: (d) => d.sortKey || 0,
      computeDialogSignature: (d, k) => `custom:${d.id}:${k}`,
      computePeerSignature: (p) => `custom-peer:${p.id}`,
      computeMessageSignature: (m) => `custom-msg:${m.id}:${m.body?.length || 0}`,
      computeFullPeerSignature: (f) => `custom-full:${f.id}`,
      computeForumTopicSignature: (t) => `custom-topic:${t.id}`,
      extractMessageSearchText: (m) => m.body || '',
      classifyMessageMediaKind: (m) => m.attachmentKind || null,
      getMediaKindsForInputFilter: (f) => (f === 'images' ? ['image'] : null),
      extractMessageThreadId: (m) => m.channelThread || 0,
      matchesMessageFilter: (m, opts) => {
        if(opts.peerId && String(m.roomId) !== String(opts.peerId)) return false;
        if(opts.inputFilter && opts.inputFilter !== 'all' && m.attachmentKind !== 'image') return false;
        return true;
      },
      createEmptySearchCounter: (filter, count = 0) => ({filter, count}),
      patchOutboxMessageSnapshot: (snap, patch) => ({...snap, body: patch.text ?? snap.body})
    });

    const tgDb = new LocalCacheDb({accountNumber: 1, driver: createMemoryDriver('tg'), codec: telegramRecordCodec});
    const matrixDb = new LocalCacheDb({accountNumber: 2, driver: createMemoryDriver('matrix'), codec: customCodec});

    const tgMsg = {
      _: 'message',
      peerId: 10,
      mid: 1,
      date: 1700000000,
      message: 'Telegram photo',
      media: {_: 'messageMediaPhoto', photo: {_: 'photo', id: '1'}},
      pFlags: {}
    };
    const matrixMsg = {
      id: 7,
      roomId: 'room-1',
      channelThread: 99,
      attachmentKind: 'image',
      body: 'MatrixBridge2026 screenshot',
      date: 1700000000
    };

    await tgDb.put('messages', {peer_id: '10', mid: 1, payload: tgMsg});
    await matrixDb.put('messages', {peer_id: 'room-1', mid: 7, payload: matrixMsg});

    const tgRow = await tgDb.get('messages', '10:1');
    const matrixRow = await matrixDb.get('messages', 'room-1:7');
    expect(tgRow.media_kind).toBe('photo');
    expect(tgRow.thread_id).toBe(0);
    expect(matrixRow.media_kind).toBe('image');
    expect(matrixRow.thread_id).toBe(99);
    expect(matrixRow.search_tokens).toEqual(['matrix', 'bridge', '2026', 'screenshot', 'mat', 'bri', '202', 'scr']);

    const tgSearch = await tgDb.searchCachedMessages({peerId: 10, query: 'photo'});
    const matrixSearch = await matrixDb.searchCachedMessages({peerId: 'room-1', query: 'screenshot', inputFilter: 'images'});
    expect(tgSearch.messages).toHaveLength(1);
    expect(matrixSearch.messages).toHaveLength(1);

    const matrixCounters = await matrixDb.getCachedSearchCounters({peerId: 'room-1', filters: ['images', 'all']});
    expect(matrixCounters).toEqual([{filter: 'images', count: 1}, {filter: 'all', count: 1}]);

    // Worker selects per-account codec from explicit provider key in init message.
    const codecs = {telegram: telegramRecordCodec, matrix: customCodec};
    const initTg = await handleLocalCacheWorkerMessage({id: 1, type: 'init', accountNumber: 11, payload: {provider: 'telegram'}}, {codecs});
    const initMatrix = await handleLocalCacheWorkerMessage({id: 2, type: 'init', accountNumber: 12, payload: {provider: 'matrix'}}, {codecs});
    expect(initTg.ok).toBe(true);
    expect(initMatrix.ok).toBe(true);
  });

  it('keeps DB prefix and schema version unchanged for existing caches', () => {
    expect(LOCAL_CACHE_DB_PREFIX).toBe('ugram-local-cache-v1');
    expect(LOCAL_CACHE_SCHEMA_VERSION).toBe(2);
  });

  it('classifies offline transport errors via @lib/mtproto/offlineError', () => {
    expect(isOfflineError('OFFLINE')).toBe(true);
    expect(isOfflineError({type: 'REQUEST_TIMEOUT'})).toBe(true);
    expect(isOfflineError({type: 'FLOOD_WAIT_10'})).toBe(false);
    expect(isOfflineError(null)).toBe(false);
  });
});

describe('telegramRecordCodec byte-identical parity with da7f214d9', () => {
  it('computes byte-identical dialog, peer, message, fullPeer, and forumTopic signatures', () => {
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
    const indexKey = telegramRecordCodec.extractDialogIndexKey(dialog);
    expect(indexKey).toBe(200);
    expect(telegramRecordCodec.computeDialogSignature(dialog, indexKey)).toBe(
      '1|200|index_0=100,index_1=200,index_2=150|42|3|39|40|1|2|1|1|1700000001|5|42|1700000002|1700000003|6'
    );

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
    expect(telegramRecordCodec.computePeerSignature(peer)).toBe(
      'user|999888|Alice|Smith||alice|555|userStatusOffline|1700000010||1|1'
    );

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
    expect(telegramRecordCodec.computeMessageSignature(msg)).toBe(
      '1700000100|1700000200|4|2|messageMediaPhoto'
    );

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
    expect(telegramRecordCodec.computeFullPeerSignature(fullPeer)).toBe(
      'channelFull|bio|12|100|5|2|1|0|777|2000000000|1|50|51|4'
    );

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
    expect(telegramRecordCodec.computeForumTopicSignature(topic)).toBe(
      '9|General|123|6|80|2|78|79|1|0|1700000300|1|0'
    );
  });

  it('produces byte-identical media_kind, thread_id, and search_tokens across every Telegram message type', () => {

    const cases = [
      {
        name: 'plain text + URL entity',
        msg: {
          _: 'message',
          peerId: 100,
          mid: 1,
          date: 1700000001,
          message: 'Check Café https://example.com/docs',
          entities: [{_: 'messageEntityUrl', offset: 11, length: 24}],
          pFlags: {}
        },
        expectedMediaKind: 'url',
        expectedThreadId: 0,
        expectedTokens: ['check', 'cafe', 'https', 'example', 'com', 'docs', 'che', 'caf', 'htt', 'exa', 'doc']
      },
      {
        name: 'photo',
        msg: {
          _: 'message',
          peerId: 100,
          mid: 2,
          date: 1700000002,
          message: 'Sunset',
          media: {_: 'messageMediaPhoto', photo: {_: 'photo', id: '1'}},
          pFlags: {}
        },
        expectedMediaKind: 'photo',
        expectedThreadId: 0,
        expectedTokens: ['sunset', 'sun']
      },
      {
        name: 'TTL self-destructing photo (excluded from photo index)',
        msg: {
          _: 'message',
          peerId: 100,
          mid: 3,
          date: 1700000003,
          message: '',
          media: {_: 'messageMediaPhoto', ttl_seconds: 10, photo: {_: 'photo', id: '2'}},
          pFlags: {}
        },
        expectedMediaKind: '',
        expectedThreadId: 0,
        expectedTokens: []
      },
      {
        name: 'video document',
        msg: {
          _: 'message',
          peerId: 100,
          mid: 4,
          date: 1700000004,
          message: '',
          media: {
            _: 'messageMediaDocument',
            document: {_: 'document', attributes: [{_: 'documentAttributeVideo', duration: 12}]}
          },
          pFlags: {}
        },
        expectedMediaKind: 'video',
        expectedThreadId: 0,
        expectedTokens: []
      },
      {
        name: 'round video note',
        msg: {
          _: 'message',
          peerId: 100,
          mid: 5,
          date: 1700000005,
          message: '',
          media: {
            _: 'messageMediaDocument',
            document: {_: 'document', attributes: [{_: 'documentAttributeVideo', pFlags: {round_message: true}}]}
          },
          pFlags: {}
        },
        expectedMediaKind: 'round',
        expectedThreadId: 0,
        expectedTokens: []
      },
      {
        name: 'animated GIF',
        msg: {
          _: 'message',
          peerId: 100,
          mid: 6,
          date: 1700000006,
          message: '',
          media: {
            _: 'messageMediaDocument',
            document: {_: 'document', attributes: [{_: 'documentAttributeAnimated'}, {_: 'documentAttributeVideo'}]}
          },
          pFlags: {}
        },
        expectedMediaKind: 'gif',
        expectedThreadId: 0,
        expectedTokens: []
      },
      {
        name: 'voice note',
        msg: {
          _: 'message',
          peerId: 100,
          mid: 7,
          date: 1700000007,
          message: '',
          media: {
            _: 'messageMediaDocument',
            document: {_: 'document', attributes: [{_: 'documentAttributeAudio', pFlags: {voice: true}}]}
          },
          pFlags: {}
        },
        expectedMediaKind: 'voice',
        expectedThreadId: 0,
        expectedTokens: []
      },
      {
        name: 'music track with title & performer',
        msg: {
          _: 'message',
          peerId: 100,
          mid: 8,
          date: 1700000008,
          message: '',
          media: {
            _: 'messageMediaDocument',
            document: {
              _: 'document',
              attributes: [{_: 'documentAttributeAudio', title: 'Nocturne', performer: 'Chopin'}]
            }
          },
          pFlags: {}
        },
        expectedMediaKind: 'music',
        expectedThreadId: 0,
        expectedTokens: ['nocturne', 'chopin', 'noc', 'cho']
      },
      {
        name: 'PDF document with camelCase + digit filename',
        msg: {
          _: 'message',
          peerId: 100,
          mid: 9,
          date: 1700000009,
          message: '',
          media: {
            _: 'messageMediaDocument',
            document: {
              _: 'document',
              mime_type: 'application/pdf',
              attributes: [{_: 'documentAttributeFilename', file_name: 'Report2026Final.pdf'}]
            }
          },
          pFlags: {}
        },
        expectedMediaKind: 'doc',
        expectedThreadId: 0,
        expectedTokens: ['report', '2026', 'final', 'pdf', 'rep', '202', 'fin']
      },
      {
        name: 'sticker (excluded from media_kind)',
        msg: {
          _: 'message',
          peerId: 100,
          mid: 10,
          date: 1700000010,
          message: '',
          media: {
            _: 'messageMediaDocument',
            document: {_: 'document', attributes: [{_: 'documentAttributeSticker'}]}
          },
          pFlags: {}
        },
        expectedMediaKind: '',
        expectedThreadId: 0,
        expectedTokens: []
      },
      {
        name: 'webpage preview',
        msg: {
          _: 'message',
          peerId: 100,
          mid: 11,
          date: 1700000011,
          message: '',
          media: {
            _: 'messageMediaWebPage',
            webpage: {_: 'webPage', title: 'Release Notes', site_name: 'Ugram', url: 'https://ugram.app'}
          },
          pFlags: {}
        },
        expectedMediaKind: 'url',
        expectedThreadId: 0,
        expectedTokens: ['release', 'notes', 'ugram', 'https', 'app', 'rel', 'not', 'ugr', 'htt']
      },
      {
        name: 'poll with question and answers',
        msg: {
          _: 'message',
          peerId: 100,
          mid: 12,
          date: 1700000012,
          message: '',
          media: {
            _: 'messageMediaPoll',
            poll: {
              question: {_: 'textWithEntities', text: 'Lunch today?'},
              answers: [{text: {_: 'textWithEntities', text: 'Ramen'}}, {text: 'Sushi'}]
            }
          },
          pFlags: {}
        },
        expectedMediaKind: '',
        expectedThreadId: 0,
        expectedTokens: ['lunch', 'today', 'ramen', 'sushi', 'lun', 'tod', 'ram', 'sus']
      },
      {
        name: 'pinned message without media',
        msg: {
          _: 'message',
          peerId: 100,
          mid: 13,
          date: 1700000013,
          message: 'Important notice',
          pFlags: {pinned: true}
        },
        expectedMediaKind: 'pinned',
        expectedThreadId: 0,
        expectedTokens: ['important', 'notice', 'imp', 'not']
      },
      {
        name: 'forum topic reply (reply_to_top_id)',
        msg: {
          _: 'message',
          peerId: -100500,
          mid: 14,
          date: 1700000014,
          message: 'Thread reply',
          reply_to: {_: 'messageReplyHeader', reply_to_top_id: 55, reply_to_msg_id: 60, pFlags: {forum_topic: true}},
          pFlags: {}
        },
        expectedMediaKind: '',
        expectedThreadId: 55,
        expectedTokens: ['thread', 'reply', 'thr', 'rep']
      },
      {
        name: 'topicCreate service message',
        msg: {
          _: 'messageService',
          peerId: -100500,
          mid: 77,
          date: 1700000015,
          action: {_: 'messageActionTopicCreate', title: 'Bugs'},
          pFlags: {}
        },
        expectedMediaKind: '',
        expectedThreadId: 77,
        expectedTokens: []
      },
      {
        name: 'saved_peer_id message',
        msg: {
          _: 'message',
          peerId: 1,
          mid: 16,
          date: 1700000016,
          message: 'Saved note',
          saved_peer_id: {_: 'peerUser', user_id: 999},
          pFlags: {}
        },
        expectedMediaKind: '',
        expectedThreadId: 999,
        expectedTokens: ['saved', 'note', 'sav', 'not']
      },
      {
        name: 'messageEmpty',
        msg: {
          _: 'messageEmpty',
          peerId: 100,
          mid: 17,
          date: 0
        },
        expectedMediaKind: '',
        expectedThreadId: 0,
        expectedTokens: []
      }
    ];

    for(const tc of cases) {
      const normalized = normalizeCacheRecord('messages', {payload: tc.msg}, 5000, telegramRecordCodec);
      expect(normalized.media_kind, tc.name).toBe(tc.expectedMediaKind);
      expect(normalized.thread_id, tc.name).toBe(tc.expectedThreadId);
      expect(normalized.search_tokens, tc.name).toEqual(tc.expectedTokens);
      expect(extractSearchTokens(tc.msg, undefined, telegramRecordCodec), tc.name).toEqual(tc.expectedTokens);
    }
  });

  it('produces exact search counter and outbox snapshot patch shapes', () => {
    const filter = {_: 'inputMessagesFilterPhotos'};
    expect(telegramRecordCodec.createEmptySearchCounter(filter)).toEqual({
      _: 'messages.searchCounter',
      pFlags: {},
      filter,
      count: 0
    });
    expect(telegramRecordCodec.createEmptySearchCounter(filter, 4)).toEqual({
      _: 'messages.searchCounter',
      pFlags: {},
      filter,
      count: 4
    });

    const original = {
      _: 'message',
      message: 'old',
      pFlags: {out: true, invert_media: true},
      media: {_: 'messageMediaWebPage'}
    };
    const patched = telegramRecordCodec.patchOutboxMessageSnapshot(original, {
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
    expect(original.pFlags.invert_media).toBe(true);
    expect(original.media).toEqual({_: 'messageMediaWebPage'});
  });
});
