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
  createExportDataState,
  extractMediaMetadata,
  filterMessagesByDateRange,
  filterMessagesByThread,
  parseDateInputToUnix,
  serializeExportToHtml,
  serializeExportToJson
} from '@components/popups/exportData/exportDataController';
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

function createMockObjectUrlScope() {
  return {
    create: vi.fn(() => 'blob:https://example.test/export-1'),
    release: vi.fn(),
    dispose: vi.fn()
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('exportDataController', () => {
  it('exports a single chat to JSON with date range filtering, media metadata, and ObjectURLScope download', async() => {
    const appExportManager = createMockExportManager({
      '42': [
        {
          offsetId: 0,
          messages: [
            {
              id: 3,
              date: parseDateInputToUnix('2026-05-10'),
              from_id: {user_id: 7},
              message: 'Inside range photo',
              media: {_: 'messageMediaPhoto', photo: {id: 'p1'}}
            },
            {
              id: 2,
              date: parseDateInputToUnix('2026-05-05'),
              from_id: {user_id: 8},
              message: 'Video ignored when unchecked',
              media: {
                _: 'messageMediaDocument',
                document: {
                  id: 'v1',
                  mime_type: 'video/mp4',
                  size: 4096,
                  attributes: [{_: 'documentAttributeVideo', duration: 12}]
                }
              }
            },
            {
              id: 1,
              date: parseDateInputToUnix('2026-04-01'),
              from_id: {user_id: 7},
              message: 'Too old'
            }
          ]
        }
      ]
    });

    const state = createExportDataState({
      peerId: 42,
      peerTitle: 'Design Team',
      fromDate: '2026-05-01',
      toDate: '2026-05-31',
      format: 'json'
    });
    const downloads = [];
    const objectUrlScope = createMockObjectUrlScope();
    const controller = createExportDataController({
      state,
      managers: ((__m) => { mockBackend({account: {...__m.appExportManager, ...(__m.appExportManager?.finishTakeoutSession ? {finishExportSession: __m.appExportManager.finishTakeoutSession} : {}), ...(__m.appExportManager?.getSplitRanges ? {getExportRanges: __m.appExportManager.getSplitRanges} : {}), ...(__m.appExportManager?.getTakeoutHistory ? {getExportHistory: __m.appExportManager.getTakeoutHistory} : {}), ...(__m.appExportManager?.initTakeoutSession ? {startExportSession: __m.appExportManager.initTakeoutSession} : {})}}); return __m; })({appExportManager}),
      objectUrlScope,
      now: () => new Date('2026-06-01T12:00:00.000Z'),
      triggerDownload: (args) => downloads.push(args)
    });

    const ok = await controller.startExport();
    expect(ok).toBe(true);
    expect(state.status).toBe('completed');
    expect(state.progress.percent).toBe(100);
    expect(state.exportedMessagesCount).toBe(2);
    expect(state.fileName).toBe('telegram-chat-42-2026-06-01.json');

    expect(appExportManager.initTakeoutSession).toHaveBeenCalledOnce();
    expect(appExportManager.getSplitRanges).toHaveBeenCalledOnce();
    expect(appExportManager.finishTakeoutSession).toHaveBeenCalledWith(true);

    expect(downloads).toHaveLength(1);
    expect(downloads[0].mimeType).toBe('application/json;charset=utf-8');
    const parsed = JSON.parse(downloads[0].content);
    expect(parsed.chats).toHaveLength(1);
    expect(parsed.chats[0].messages).toHaveLength(2);
    expect(parsed.chats[0].messages[0].text).toBe('Video ignored when unchecked');
    expect(parsed.chats[0].messages[0].media).toBeUndefined();
    expect(parsed.chats[0].messages[1].media).toEqual({type: 'photo', id: 'p1'});

    controller.dispose();
    expect(objectUrlScope.dispose).toHaveBeenCalledOnce();
  });

  it('filters forum topic messages and serializes standalone HTML', async() => {
    const appExportManager = createMockExportManager({
      '-1001': [
        {
          offsetId: 0,
          messages: [
            {id: 50, date: 1700000000, message: 'Topic root <script>alert(1)</script>'},
            {id: 51, date: 1700000010, message: 'Reply in topic', reply_to: {reply_to_top_id: 50}},
            {id: 52, date: 1700000020, message: 'Other topic', reply_to: {reply_to_top_id: 99}}
          ]
        }
      ]
    });

    const state = createExportDataState({
      peerId: -1001,
      peerTitle: 'Community',
      threadId: 50,
      topicTitle: 'Releases',
      format: 'html'
    });
    const downloads = [];
    const controller = createExportDataController({
      state,
      managers: ((__m) => { mockBackend({account: {...__m.appExportManager, ...(__m.appExportManager?.finishTakeoutSession ? {finishExportSession: __m.appExportManager.finishTakeoutSession} : {}), ...(__m.appExportManager?.getSplitRanges ? {getExportRanges: __m.appExportManager.getSplitRanges} : {}), ...(__m.appExportManager?.getTakeoutHistory ? {getExportHistory: __m.appExportManager.getTakeoutHistory} : {}), ...(__m.appExportManager?.initTakeoutSession ? {startExportSession: __m.appExportManager.initTakeoutSession} : {})}}); return __m; })({appExportManager}),
      now: () => new Date('2026-06-01T12:00:00.000Z'),
      triggerDownload: (args) => downloads.push(args)
    });

    const ok = await controller.startExport();
    expect(ok).toBe(true);
    expect(state.exportedMessagesCount).toBe(2);
    expect(state.fileName).toBe('telegram-topic--1001-50-2026-06-01.html');
    expect(downloads[0].mimeType).toBe('text/html;charset=utf-8');
    expect(downloads[0].content).toContain('<!doctype html>');
    expect(downloads[0].content).toContain('Releases');
    expect(downloads[0].content).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(downloads[0].content).not.toContain('Other topic');
  });

  it('cancels an in-flight export cleanly and calls finishTakeoutSession(false)', async() => {
    let resolveHistory;
    const appExportManager = {
      initTakeoutSession: vi.fn(async() => ({_: 'account.takeout', id: '777'})),
      finishTakeoutSession: vi.fn(async() => true),
      getSplitRanges: vi.fn(async() => []),
      getTakeoutHistory: vi.fn(() => new Promise((resolve) => {
        resolveHistory = resolve;
      }))
    };

    const state = createExportDataState({peerId: 10, format: 'json'});
    const downloads = [];
    const controller = createExportDataController({
      state,
      managers: ((__m) => { mockBackend({account: {...__m.appExportManager, ...(__m.appExportManager?.finishTakeoutSession ? {finishExportSession: __m.appExportManager.finishTakeoutSession} : {}), ...(__m.appExportManager?.getSplitRanges ? {getExportRanges: __m.appExportManager.getSplitRanges} : {}), ...(__m.appExportManager?.getTakeoutHistory ? {getExportHistory: __m.appExportManager.getTakeoutHistory} : {}), ...(__m.appExportManager?.initTakeoutSession ? {startExportSession: __m.appExportManager.initTakeoutSession} : {})}}); return __m; })({appExportManager}),
      triggerDownload: (args) => downloads.push(args)
    });

    const exportPromise = controller.startExport();
    await vi.waitFor(() => expect(appExportManager.getTakeoutHistory).toHaveBeenCalledOnce());

    await controller.cancelExport();
    resolveHistory({messages: [{id: 1, date: 1700000000, message: 'Late'}]});
    const ok = await exportPromise;

    expect(ok).toBe(false);
    expect(state.status).toBe('cancelled');
    expect(downloads).toHaveLength(0);
    expect(appExportManager.finishTakeoutSession).toHaveBeenCalledWith(false);
  });

  it('rejects invalid date ranges without starting a takeout session', async() => {
    const appExportManager = createMockExportManager();
    const state = createExportDataState({
      peerId: 10,
      fromDate: '2026-06-10',
      toDate: '2026-06-01'
    });
    const controller = createExportDataController({
      state,
      managers: ((__m) => { mockBackend({account: {...__m.appExportManager, ...(__m.appExportManager?.finishTakeoutSession ? {finishExportSession: __m.appExportManager.finishTakeoutSession} : {}), ...(__m.appExportManager?.getSplitRanges ? {getExportRanges: __m.appExportManager.getSplitRanges} : {}), ...(__m.appExportManager?.getTakeoutHistory ? {getExportHistory: __m.appExportManager.getTakeoutHistory} : {}), ...(__m.appExportManager?.initTakeoutSession ? {startExportSession: __m.appExportManager.initTakeoutSession} : {})}}); return __m; })({appExportManager})
    });

    const ok = await controller.startExport();
    expect(ok).toBe(false);
    expect(state.status).toBe('error');
    expect(state.error).toContain('Start date');
    expect(appExportManager.initTakeoutSession).not.toHaveBeenCalled();
  });

  it('provides pure helpers for date filtering, thread filtering, media extraction, and serialization', () => {
    const messages = [
      {id: 10, date: 100, message: 'root'},
      {id: 11, date: 200, message: 'child', reply_to: {pFlags: {forum_topic: true}, reply_to_msg_id: 10}},
      {id: 12, date: 300, message: 'outside'}
    ];
    expect(filterMessagesByDateRange(messages, 150, 250).map((m) => m.id)).toEqual([11]);
    expect(filterMessagesByThread(messages, 10).map((m) => m.id)).toEqual([10, 11]);
    expect(extractMediaMetadata({
      media: {
        _: 'messageMediaDocument',
        document: {
          id: 'doc-1',
          mime_type: 'application/pdf',
          size: 2048,
          attributes: [{_: 'documentAttributeFilename', file_name: 'report.pdf'}]
        }
      }
    }, {files: true})).toEqual({
      type: 'files',
      id: 'doc-1',
      fileName: 'report.pdf',
      mimeType: 'application/pdf',
      size: 2048,
      duration: undefined
    });
    expect(serializeExportToJson({scope: 'account'})).toContain('"scope": "account"');
    expect(serializeExportToHtml({scope: 'account', exportedAt: '2026-06-01', chats: []})).toContain('Telegram Account Data Export');
  });
});
