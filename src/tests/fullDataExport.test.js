import {strFromU8, unzipSync} from 'fflate';
import {afterEach, describe, expect, it, vi} from 'vitest';

vi.mock('@lib/apiManagerProxy', () => ({
  default: {
    invoke: vi.fn(),
    invokeVoid: vi.fn(),
    addSharedObjectURLUpdateListener: vi.fn(() => () => {})
  }
}));

import {
  createExportDataController,
  createExportDataState
} from '@components/popups/exportData/exportDataController';
import {createZipArchive} from '@lib/export/exportArchive';
import {
  fetchExportContacts,
  normalizeContactEntry,
  serializeContactsToHtml
} from '@lib/export/exportContacts';
import {
  buildMediaRelativePath,
  clampMediaMaxSizeMb,
  MB,
  selectPhotoDownloadThumb
} from '@lib/export/exportMedia';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createMockExportManager(pagesByPeer = {}) {
  return {
    initTakeoutSession: vi.fn(async() => ({_: 'account.takeout', id: '999'})),
    finishTakeoutSession: vi.fn(async() => true),
    getSplitRanges: vi.fn(async() => [{min_id: 1, max_id: 100}]),
    getTakeoutHistory: vi.fn(async({peerId, offsetId = 0}) => {
      const pages = pagesByPeer[String(peerId)] || [];
      const page = pages.find((entry) => (entry.offsetId || 0) === offsetId);
      return {messages: page ? page.messages : []};
    })
  };
}

function makeBytes(text) {
  return new TextEncoder().encode(text);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Wave C1 — Full Data Export (Contacts & Binary Media ZIP)', () => {
  it('exports full contact entries into JSON contacts.list when accountSections.contacts is enabled', async() => {
    const usersById = {
      101: {
        _: 'user',
        id: 101,
        first_name: 'Alice',
        last_name: 'Lovelace',
        username: 'alice',
        phone: '+15550101',
        date: 1700000000
      },
      102: {
        _: 'user',
        id: 102,
        first_name: 'Bob',
        last_name: '',
        usernames: [
          {username: 'old_bob', pFlags: {disabled: true}},
          {username: 'bob_dev', active: true}
        ],
        phone: '15550102'
      }
    };
    const appUsersManager = {
      getContacts: vi.fn(async() => [101, 102, 101]),
      getUser: vi.fn((id) => usersById[id])
    };
    const appExportManager = createMockExportManager({
      '101': [{offsetId: 0, messages: [{id: 1, date: 1700000100, message: 'Hello Alice'}]}]
    });

    const state = createExportDataState({
      scope: 'account',
      format: 'json',
      accountSections: {contacts: true}
    });
    const downloads = [];
    const controller = createExportDataController({
      state,
      peerIds: [101],
      managers: ((__m) => { mockBackend({account: {...__m.appExportManager, ...(__m.appExportManager?.finishTakeoutSession ? {finishExportSession: __m.appExportManager.finishTakeoutSession} : {}), ...(__m.appExportManager?.getSplitRanges ? {getExportRanges: __m.appExportManager.getSplitRanges} : {}), ...(__m.appExportManager?.getTakeoutHistory ? {getExportHistory: __m.appExportManager.getTakeoutHistory} : {}), ...(__m.appExportManager?.initTakeoutSession ? {startExportSession: __m.appExportManager.initTakeoutSession} : {})}, users: {...__m.appUsersManager, ...(__m.appUsersManager?.getApiUsers ? {fetchUsers: __m.appUsersManager.getApiUsers} : {}), ...(__m.appUsersManager?.getUserInput ? {resolveUserRef: __m.appUsersManager.getUserInput} : {})}}); return __m; })({appExportManager, appUsersManager}),
      now: () => new Date('2026-06-01T12:00:00.000Z'),
      triggerDownload: (args) => downloads.push(args)
    });

    const ok = await controller.startExport();
    expect(ok).toBe(true);
    expect(appUsersManager.getContacts).toHaveBeenCalledOnce();
    expect(state.exportedContactsCount).toBe(2);
    expect(downloads).toHaveLength(1);
    expect(downloads[0].mimeType).toBe('application/json;charset=utf-8');

    const parsed = JSON.parse(downloads[0].content);
    expect(parsed.contacts.list).toEqual([
      {
        id: 101,
        first_name: 'Alice',
        last_name: 'Lovelace',
        username: 'alice',
        phone_number: '+15550101',
        date: new Date(1700000000 * 1000).toISOString()
      },
      {
        id: 102,
        first_name: 'Bob',
        last_name: '',
        username: 'bob_dev',
        phone_number: '15550102',
        date: '2026-06-01T12:00:00.000Z'
      }
    ]);
  });

  it('skips fetching contacts when accountSections.contacts is disabled', async() => {
    const appUsersManager = {
      getContacts: vi.fn(async() => [101]),
      getUser: vi.fn()
    };
    const appExportManager = createMockExportManager({
      '101': [{offsetId: 0, messages: [{id: 1, date: 1700000100, message: 'No contacts'}]}]
    });

    const state = createExportDataState({
      scope: 'account',
      format: 'json',
      accountSections: {contacts: false}
    });
    const downloads = [];
    const controller = createExportDataController({
      state,
      peerIds: [101],
      managers: ((__m) => { mockBackend({account: {...__m.appExportManager, ...(__m.appExportManager?.finishTakeoutSession ? {finishExportSession: __m.appExportManager.finishTakeoutSession} : {}), ...(__m.appExportManager?.getSplitRanges ? {getExportRanges: __m.appExportManager.getSplitRanges} : {}), ...(__m.appExportManager?.getTakeoutHistory ? {getExportHistory: __m.appExportManager.getTakeoutHistory} : {}), ...(__m.appExportManager?.initTakeoutSession ? {startExportSession: __m.appExportManager.initTakeoutSession} : {})}, users: {...__m.appUsersManager, ...(__m.appUsersManager?.getApiUsers ? {fetchUsers: __m.appUsersManager.getApiUsers} : {}), ...(__m.appUsersManager?.getUserInput ? {resolveUserRef: __m.appUsersManager.getUserInput} : {})}}); return __m; })({appExportManager, appUsersManager}),
      now: () => new Date('2026-06-01T12:00:00.000Z'),
      triggerDownload: (args) => downloads.push(args)
    });

    const ok = await controller.startExport();
    expect(ok).toBe(true);
    expect(appUsersManager.getContacts).not.toHaveBeenCalled();
    expect(state.exportedContactsCount).toBe(0);
    const parsed = JSON.parse(downloads[0].content);
    expect(parsed.contacts).toBeUndefined();
  });

  it('bundles lists/contacts.html and index link in HTML account export ZIP', async() => {
    const appUsersManager = {
      getContacts: vi.fn(async() => [
        {
          id: 501,
          first_name: 'Ada',
          last_name: '<King>',
          username: 'ada',
          phone: '+44123456',
          date: 1710000000
        }
      ])
    };
    const appExportManager = createMockExportManager({
      '501': [{offsetId: 0, messages: [{id: 10, date: 1710000100, message: 'Hi Ada'}]}]
    });

    const state = createExportDataState({
      scope: 'account',
      format: 'html',
      accountSections: {contacts: true}
    });
    const downloads = [];
    const controller = createExportDataController({
      state,
      peerIds: [501],
      managers: ((__m) => { mockBackend({account: {...__m.appExportManager, ...(__m.appExportManager?.finishTakeoutSession ? {finishExportSession: __m.appExportManager.finishTakeoutSession} : {}), ...(__m.appExportManager?.getSplitRanges ? {getExportRanges: __m.appExportManager.getSplitRanges} : {}), ...(__m.appExportManager?.getTakeoutHistory ? {getExportHistory: __m.appExportManager.getTakeoutHistory} : {}), ...(__m.appExportManager?.initTakeoutSession ? {startExportSession: __m.appExportManager.initTakeoutSession} : {})}, users: {...__m.appUsersManager, ...(__m.appUsersManager?.getApiUsers ? {fetchUsers: __m.appUsersManager.getApiUsers} : {}), ...(__m.appUsersManager?.getUserInput ? {resolveUserRef: __m.appUsersManager.getUserInput} : {})}}); return __m; })({appExportManager, appUsersManager}),
      now: () => new Date('2026-06-01T12:00:00.000Z'),
      triggerDownload: (args) => downloads.push(args)
    });

    const ok = await controller.startExport();
    expect(ok).toBe(true);
    expect(state.fileName).toBe('telegram-export-2026-06-01.zip');
    expect(downloads[0].mimeType).toBe('application/zip');

    const files = unzipSync(downloads[0].content);
    expect(Object.keys(files).sort()).toEqual(['export_results.html', 'lists/contacts.html']);

    const indexHtml = strFromU8(files['export_results.html']);
    expect(indexHtml).toContain('href="lists/contacts.html"');
    expect(indexHtml).toContain('Contacts (1)');

    const contactsHtml = strFromU8(files['lists/contacts.html']);
    expect(contactsHtml).toContain('href="../export_results.html"');
    expect(contactsHtml).toContain('Ada &lt;King&gt;');
    expect(contactsHtml).toContain('@ada');
    expect(contactsHtml).toContain('+44123456');
    expect(contactsHtml).toContain('501');
  });

  it('downloads binary media (cache-first), organizes subfolders, references real paths in JSON and ZIP', async() => {
    const photoObj = {
      _: 'photo',
      id: '123',
      sizes: [
        {_: 'photoSize', type: 'm', w: 320, h: 240, size: 1024},
        {_: 'photoSizeProgressive', type: 'y', w: 1280, h: 960, sizes: [2048, 8192]}
      ]
    };
    const videoDoc = {
      _: 'document',
      id: '456',
      mime_type: 'video/mp4',
      size: 512,
      attributes: [{_: 'documentAttributeVideo', duration: 9}]
    };
    const voiceDoc = {
      _: 'document',
      id: '789',
      mime_type: 'audio/ogg',
      size: 256,
      attributes: [{_: 'documentAttributeAudio', duration: 4, pFlags: {voice: true}}]
    };
    const pdfDoc = {
      _: 'document',
      id: '901',
      mime_type: 'application/pdf',
      size: 1024,
      attributes: [{_: 'documentAttributeFilename', file_name: 'report.pdf'}]
    };

    const appExportManager = createMockExportManager({
      '42': [
        {
          offsetId: 0,
          messages: [
            {id: 1, date: 1700000010, message: 'Photo msg', media: {_: 'messageMediaPhoto', photo: photoObj}},
            {id: 2, date: 1700000020, message: 'Video msg', media: {_: 'messageMediaDocument', document: videoDoc}},
            {id: 3, date: 1700000030, message: 'Voice msg', media: {_: 'messageMediaDocument', document: voiceDoc}},
            {id: 4, date: 1700000040, message: 'File msg', media: {_: 'messageMediaDocument', document: pdfDoc}}
          ]
        }
      ]
    });

    const cachedPhotoBytes = makeBytes('JPEG-CACHED-BYTES');
    const videoBytes = makeBytes('MP4-NETWORK-BYTES');
    const voiceBytes = makeBytes('OGG-NETWORK-BYTES');
    const pdfBytes = makeBytes('PDF-NETWORK-BYTES');

    const downloadCalls = [];
    const appDownloadManager = {
      downloadMedia: vi.fn(async(options) => {
        downloadCalls.push({id: options.media.id, onlyCache: Boolean(options.onlyCache), thumbType: options.thumb?.type});
        if(options.media.id === '123' && options.onlyCache) {
          return new Blob([cachedPhotoBytes], {type: 'image/jpeg'});
        }
        if(options.onlyCache) {
          throw new Error('NOT_IN_CACHE');
        }
        if(options.media.id === '456') return videoBytes;
        if(options.media.id === '789') return voiceBytes;
        if(options.media.id === '901') return pdfBytes;
        throw new Error('UNKNOWN');
      })
    };

    const phases = [];
    const state = createExportDataState({
      peerId: 42,
      peerTitle: 'Media Chat',
      format: 'json',
      includeMediaFiles: true,
      mediaMaxSizeMb: 16,
      media: {
        photos: true,
        videos: true,
        voiceMessages: true,
        files: true
      }
    });
    const downloads = [];
    const controller = createExportDataController({
      state,
      managers: ((__m) => { mockBackend({account: {...__m.appExportManager, ...(__m.appExportManager?.finishTakeoutSession ? {finishExportSession: __m.appExportManager.finishTakeoutSession} : {}), ...(__m.appExportManager?.getSplitRanges ? {getExportRanges: __m.appExportManager.getSplitRanges} : {}), ...(__m.appExportManager?.getTakeoutHistory ? {getExportHistory: __m.appExportManager.getTakeoutHistory} : {}), ...(__m.appExportManager?.initTakeoutSession ? {startExportSession: __m.appExportManager.initTakeoutSession} : {})}}); return __m; })({appExportManager, appDownloadManager}),
      now: () => new Date('2026-06-01T12:00:00.000Z'),
      onStateChange: (s) => {
        if(s.progress.phase && phases[phases.length - 1] !== s.progress.phase) {
          phases.push(s.progress.phase);
        }
      },
      triggerDownload: (args) => downloads.push(args)
    });

    const ok = await controller.startExport();
    expect(ok).toBe(true);
    expect(state.fileName).toBe('telegram-chat-42-2026-06-01.zip');
    expect(state.exportedMediaCount).toBe(4);
    expect(state.skippedMediaCount).toBe(0);
    expect(state.failedMediaCount).toBe(0);
    expect(phases).toContain('downloading_media');
    expect(phases).toContain('serializing');
    expect(phases[phases.length - 1]).toBe('completed');

    // Takeout session received files: true + fileMaxSize in bytes
    expect(appExportManager.initTakeoutSession).toHaveBeenCalledWith(expect.objectContaining({
      files: true,
      fileMaxSize: 16 * MB
    }));

    // Cached photo used cache only (never hit network) and selected largest progressive thumb 'y'
    const photoCalls = downloadCalls.filter((c) => c.id === '123');
    expect(photoCalls).toEqual([{id: '123', onlyCache: true, thumbType: 'y'}]);

    // Uncached video tried cache first, then downloaded from network
    const videoCalls = downloadCalls.filter((c) => c.id === '456');
    expect(videoCalls).toEqual([
      {id: '456', onlyCache: true, thumbType: undefined},
      {id: '456', onlyCache: false, thumbType: undefined}
    ]);

    expect(downloads).toHaveLength(1);
    expect(downloads[0].mimeType).toBe('application/zip');

    const files = unzipSync(downloads[0].content);
    expect(Object.keys(files).sort()).toEqual([
      'files/report.pdf',
      'photos/photo_123.jpg',
      'result.json',
      'video_files/video_456.mp4',
      'voice_messages/voice_789.ogg'
    ]);

    expect(strFromU8(files['photos/photo_123.jpg'])).toBe('JPEG-CACHED-BYTES');
    expect(strFromU8(files['video_files/video_456.mp4'])).toBe('MP4-NETWORK-BYTES');
    expect(strFromU8(files['voice_messages/voice_789.ogg'])).toBe('OGG-NETWORK-BYTES');
    expect(strFromU8(files['files/report.pdf'])).toBe('PDF-NETWORK-BYTES');

    const parsed = JSON.parse(strFromU8(files['result.json']));
    const msgs = parsed.chats[0].messages;
    expect(msgs[0].photo).toBe('photos/photo_123.jpg');
    expect(msgs[0].media.file).toBe('photos/photo_123.jpg');
    expect(msgs[1].file).toBe('video_files/video_456.mp4');
    expect(msgs[1].media_type).toBe('video_file');
    expect(msgs[2].file).toBe('voice_messages/voice_789.ogg');
    expect(msgs[2].media_type).toBe('voice_message');
    expect(msgs[3].file).toBe('files/report.pdf');
  });

  it('references relative media paths in HTML export ZIP (<img src="photos/...">, <video>, <audio>, <a>)', async() => {
    const appExportManager = createMockExportManager({
      '77': [
        {
          offsetId: 0,
          messages: [
            {id: 1, date: 1700000010, message: 'Pic', media: {_: 'messageMediaPhoto', photo: {_: 'photo', id: '123'}}},
            {
              id: 2,
              date: 1700000020,
              message: 'Clip',
              media: {
                _: 'messageMediaDocument',
                document: {_: 'document', id: '456', mime_type: 'video/mp4', size: 128, attributes: [{_: 'documentAttributeVideo', duration: 3}]}
              }
            },
            {
              id: 3,
              date: 1700000030,
              message: 'Voice',
              media: {
                _: 'messageMediaDocument',
                document: {_: 'document', id: '789', mime_type: 'audio/ogg', size: 64, attributes: [{_: 'documentAttributeAudio', duration: 2, pFlags: {voice: true}}]}
              }
            },
            {
              id: 4,
              date: 1700000040,
              message: 'Doc',
              media: {
                _: 'messageMediaDocument',
                document: {_: 'document', id: '999', mime_type: 'application/pdf', size: 64, attributes: [{_: 'documentAttributeFilename', file_name: 'notes.pdf'}]}
              }
            }
          ]
        }
      ]
    });

    const appDownloadManager = {
      downloadMedia: vi.fn(async() => makeBytes('BINARY'))
    };

    const state = createExportDataState({
      peerId: 77,
      peerTitle: 'HTML Media Chat',
      format: 'html',
      includeMediaFiles: true,
      media: {photos: true, videos: true, voiceMessages: true, files: true}
    });
    const downloads = [];
    const controller = createExportDataController({
      state,
      managers: ((__m) => { mockBackend({account: {...__m.appExportManager, ...(__m.appExportManager?.finishTakeoutSession ? {finishExportSession: __m.appExportManager.finishTakeoutSession} : {}), ...(__m.appExportManager?.getSplitRanges ? {getExportRanges: __m.appExportManager.getSplitRanges} : {}), ...(__m.appExportManager?.getTakeoutHistory ? {getExportHistory: __m.appExportManager.getTakeoutHistory} : {}), ...(__m.appExportManager?.initTakeoutSession ? {startExportSession: __m.appExportManager.initTakeoutSession} : {})}}); return __m; })({appExportManager, appDownloadManager}),
      now: () => new Date('2026-06-01T12:00:00.000Z'),
      triggerDownload: (args) => downloads.push(args)
    });

    const ok = await controller.startExport();
    expect(ok).toBe(true);
    const files = unzipSync(downloads[0].content);
    const html = strFromU8(files['export_results.html']);
    expect(html).toContain('<img class="msg-photo" src="photos/photo_123.jpg" alt="Photo">');
    expect(html).toContain('<video class="msg-video" controls src="video_files/video_456.mp4"></video>');
    expect(html).toContain('<audio class="msg-audio" controls src="voice_messages/voice_789.ogg"></audio>');
    expect(html).toContain('href="files/notes.pdf"');
  });

  it('skips oversized and failed media items cleanly without aborting the export', async() => {
    const appExportManager = createMockExportManager({
      '88': [
        {
          offsetId: 0,
          messages: [
            {
              id: 1,
              date: 1700000010,
              message: 'Too big video',
              media: {
                _: 'messageMediaDocument',
                document: {
                  _: 'document',
                  id: 'big-1',
                  mime_type: 'video/mp4',
                  size: 20 * MB,
                  attributes: [{_: 'documentAttributeVideo', duration: 300}]
                }
              }
            },
            {
              id: 2,
              date: 1700000020,
              message: 'Broken photo',
              media: {_: 'messageMediaPhoto', photo: {_: 'photo', id: 'broken-2'}}
            },
            {
              id: 3,
              date: 1700000030,
              message: 'Good photo',
              media: {_: 'messageMediaPhoto', photo: {_: 'photo', id: 'ok-3'}}
            }
          ]
        }
      ]
    });

    const appDownloadManager = {
      downloadMedia: vi.fn(async(options) => {
        if(options.media.id === 'broken-2') {
          throw new Error('FILE_REFERENCE_EXPIRED');
        }
        if(options.media.id === 'ok-3') {
          return makeBytes('VALID-JPG');
        }
        throw new Error('SHOULD_NOT_DOWNLOAD_OVERSIZED');
      })
    };

    const state = createExportDataState({
      peerId: 88,
      format: 'json',
      includeMediaFiles: true,
      mediaMaxSizeMb: 8,
      media: {photos: true, videos: true}
    });
    const downloads = [];
    const controller = createExportDataController({
      state,
      managers: ((__m) => { mockBackend({account: {...__m.appExportManager, ...(__m.appExportManager?.finishTakeoutSession ? {finishExportSession: __m.appExportManager.finishTakeoutSession} : {}), ...(__m.appExportManager?.getSplitRanges ? {getExportRanges: __m.appExportManager.getSplitRanges} : {}), ...(__m.appExportManager?.getTakeoutHistory ? {getExportHistory: __m.appExportManager.getTakeoutHistory} : {}), ...(__m.appExportManager?.initTakeoutSession ? {startExportSession: __m.appExportManager.initTakeoutSession} : {})}}); return __m; })({appExportManager, appDownloadManager}),
      now: () => new Date('2026-06-01T12:00:00.000Z'),
      triggerDownload: (args) => downloads.push(args)
    });

    const ok = await controller.startExport();
    expect(ok).toBe(true);
    expect(state.status).toBe('completed');
    expect(state.exportedMediaCount).toBe(1);
    expect(state.skippedMediaCount).toBe(1);
    expect(state.failedMediaCount).toBe(1);

    // Oversized item was never requested from downloadManager
    const requestedIds = appDownloadManager.downloadMedia.mock.calls.map(([opts]) => opts.media.id);
    expect(requestedIds).not.toContain('big-1');

    const files = unzipSync(downloads[0].content);
    expect(Object.keys(files).sort()).toEqual(['photos/photo_ok-3.jpg', 'result.json']);

    const parsed = JSON.parse(strFromU8(files['result.json']));
    expect(parsed.mediaStats).toEqual({downloaded: 1, skipped: 1, failed: 1});
    const msgs = parsed.chats[0].messages;
    expect(msgs[0].file).toBeUndefined();
    expect(msgs[0].media.skippedReason).toBe('oversized');
    expect(msgs[1].photo).toBeUndefined();
    expect(msgs[1].media.error).toBe('FILE_REFERENCE_EXPIRED');
    expect(msgs[2].photo).toBe('photos/photo_ok-3.jpg');
  });

  it('cancels cleanly during media download phase and finishes takeout with success=false', async() => {
    let resolveDownload;
    const appExportManager = createMockExportManager({
      '90': [
        {
          offsetId: 0,
          messages: [
            {id: 1, date: 1700000010, message: 'Slow photo', media: {_: 'messageMediaPhoto', photo: {_: 'photo', id: 'slow-1'}}}
          ]
        }
      ]
    });
    const appDownloadManager = {
      downloadMedia: vi.fn((options) => {
        if(options.onlyCache) return Promise.reject(new Error('MISS'));
        return new Promise((resolve) => {
          resolveDownload = resolve;
        });
      })
    };

    const state = createExportDataState({
      peerId: 90,
      format: 'json',
      includeMediaFiles: true,
      media: {photos: true}
    });
    const downloads = [];
    const controller = createExportDataController({
      state,
      managers: ((__m) => { mockBackend({account: {...__m.appExportManager, ...(__m.appExportManager?.finishTakeoutSession ? {finishExportSession: __m.appExportManager.finishTakeoutSession} : {}), ...(__m.appExportManager?.getSplitRanges ? {getExportRanges: __m.appExportManager.getSplitRanges} : {}), ...(__m.appExportManager?.getTakeoutHistory ? {getExportHistory: __m.appExportManager.getTakeoutHistory} : {}), ...(__m.appExportManager?.initTakeoutSession ? {startExportSession: __m.appExportManager.initTakeoutSession} : {})}}); return __m; })({appExportManager, appDownloadManager}),
      triggerDownload: (args) => downloads.push(args)
    });

    const promise = controller.startExport();
    await vi.waitFor(() => expect(resolveDownload).toBeTypeOf('function'));

    await controller.cancelExport();
    resolveDownload(makeBytes('LATE-BYTES'));
    const ok = await promise;

    expect(ok).toBe(false);
    expect(state.status).toBe('cancelled');
    expect(downloads).toHaveLength(0);
    expect(appExportManager.finishTakeoutSession).toHaveBeenCalledWith(false);
  });

  it('provides pure helpers for size clamping, path deduplication, contacts normalization, and ZIP creation', async() => {
    expect(clampMediaMaxSizeMb(0)).toBe(8);
    expect(clampMediaMaxSizeMb(128)).toBe(64);
    expect(clampMediaMaxSizeMb(32)).toBe(32);

    expect(selectPhotoDownloadThumb({
      sizes: [
        {_: 'photoStrippedSize', bytes: new Uint8Array([1, 2])},
        {_: 'photoSize', type: 'm', size: 1000},
        {_: 'photoSize', type: 'x', size: 9000}
      ]
    })).toEqual({_: 'photoSize', type: 'x', size: 9000});

    const used = new Set();
    expect(buildMediaRelativePath({type: 'files', folder: 'files', id: '1', fileName: '../secret/report.pdf'}, used)).toBe('files/report.pdf');
    expect(buildMediaRelativePath({type: 'files', folder: 'files', id: '2', fileName: 'report.pdf'}, used)).toBe('files/report_2.pdf');

    expect(normalizeContactEntry({id: 5, first_name: 'Jane', last_name: 'Doe', username: '@jane', phone: '+1234', date: 1700000000})).toEqual({
      id: 5,
      first_name: 'Jane',
      last_name: 'Doe',
      username: 'jane',
      phone_number: '+1234',
      date: new Date(1700000000 * 1000).toISOString()
    });

    const emptyContacts = await fetchExportContacts({});
    expect(emptyContacts.list).toEqual([]);
    expect(serializeContactsToHtml(emptyContacts)).toContain('No contacts exported.');

    const zip = createZipArchive({'hello.txt': 'world', 'bin/data.bin': makeBytes('abc')});
    const extracted = unzipSync(zip);
    expect(strFromU8(extracted['hello.txt'])).toBe('world');
    expect(strFromU8(extracted['bin/data.bin'])).toBe('abc');
  });
});
