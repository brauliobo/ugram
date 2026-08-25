import '@helpers/peerIdPolyfill';
import {
  createPrivateSearchController,
  formatPrivateSearchTimestamp,
  getPrivateSearchMessagePreview,
  getPrivateSearchQuery,
  getPrivateSearchThreadId
} from '@components/vueTabs/privateSearchModel';

function message(mid, text, overrides = {}) {
  return {
    _: 'message',
    id: mid,
    mid,
    peerId: 31,
    fromId: 12,
    date: 1_700_000_000 + mid,
    message: text,
    pFlags: {},
    ...overrides
  };
}

describe('privateSearchModel', () => {
  it('normalizes optional state and presents text, media, and timestamps', () => {
    expect(getPrivateSearchQuery({peerId: 1})).toBe('');
    expect(getPrivateSearchThreadId({peerId: 1})).toBe(0);
    expect(getPrivateSearchQuery({peerId: 1, query: 'hello'})).toBe('hello');
    expect(getPrivateSearchThreadId({peerId: 1, threadId: 7})).toBe(7);
    expect(getPrivateSearchMessagePreview(message(1, '  matched text  '))).toBe('matched text');
    expect(getPrivateSearchMessagePreview(message(2, '', {media: {_: 'messageMediaPhoto'}}))).toBe('Photo');
    expect(getPrivateSearchMessagePreview(message(3, '', {
      media: {
        _: 'messageMediaDocument',
        document: {attributes: [{_: 'documentAttributeFilename', file_name: 'invoice.pdf'}]}
      }
    }))).toBe('invoice.pdf');
    expect(formatPrivateSearchTimestamp(1_700_000_000, new Date(1_700_000_000 * 1000), 'en-US')).toMatch(/\d/);
  });

  it('searches immediately with the manager contract and publishes result rows', async() => {
    const messagesManager = {
      getHistory: vi.fn(async() => ({count: 2, messages: [message(20, 'invoice one'), message(19, 'invoice two')]}))
    };
    const controller = createPrivateSearchController({
      messagesManager,
      peerId: 31,
      threadId: 4,
      query: 'invoice',
      pageSize: 20
    });
    const snapshots = [];
    controller.subscribe((snapshot) => snapshots.push(snapshot));
    controller.start();
    await vi.waitFor(() => expect(controller.getSnapshot().loading).toBe(false));
    expect(messagesManager.getHistory).toHaveBeenCalledWith({
      peerId: 31,
      query: 'invoice',
      inputFilter: {_: 'inputMessagesFilterEmpty'},
      offsetId: 0,
      limit: 20,
      threadId: 4
    });
    expect(controller.getSnapshot()).toMatchObject({count: 2, done: true});
    expect(controller.getSnapshot().results.map((row) => row.mid)).toEqual([20, 19]);
    expect(snapshots.some((snapshot) => snapshot.loading)).toBe(true);
    controller.dispose();
  });

  it('debounces changes and ignores a superseded request', async() => {
    vi.useFakeTimers();
    const resolvers = [];
    const messagesManager = {
      getHistory: vi.fn(() => new Promise((resolve) => resolvers.push(resolve)))
    };
    const controller = createPrivateSearchController({messagesManager, peerId: 31, query: '', debounceMs: 30});
    controller.setQuery('first');
    await vi.advanceTimersByTimeAsync(30);
    controller.setQuery('second');
    await vi.advanceTimersByTimeAsync(30);
    resolvers[0]({count: 1, messages: [message(10, 'stale')]});
    resolvers[1]({count: 1, messages: [message(9, 'second')]});
    await Promise.resolve();
    await Promise.resolve();
    expect(controller.getSnapshot().results.map((row) => row.mid)).toEqual([9]);
    controller.dispose();
    vi.useRealTimers();
  });

  it('paginates, deduplicates the boundary item, and stops at the server count', async() => {
    const messagesManager = {
      getHistory: vi.fn()
        .mockResolvedValueOnce({count: 3, messages: [message(20, 'one'), message(19, 'two')]})
        .mockResolvedValueOnce({count: 3, messages: [message(19, 'two'), message(18, 'three')]})
    };
    const controller = createPrivateSearchController({messagesManager, peerId: 31, query: 'x', pageSize: 2});
    controller.start();
    await vi.waitFor(() => expect(controller.getSnapshot().results).toHaveLength(2));
    await controller.loadMore();
    expect(controller.getSnapshot().results.map((row) => row.mid)).toEqual([20, 19, 18]);
    expect(controller.getSnapshot().done).toBe(true);
    expect(messagesManager.getHistory.mock.calls[1][0].offsetId).toBe(19);
    controller.dispose();
  });

  it('surfaces retryable failures and cancels scheduled work on disposal', async() => {
    vi.useFakeTimers();
    const onError = vi.fn();
    const messagesManager = {getHistory: vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({count: 0, messages: []})};
    const controller = createPrivateSearchController({messagesManager, peerId: 31, query: 'x', onError});
    controller.start();
    await vi.waitFor(() => expect(controller.getSnapshot().error).toBeTruthy());
    expect(onError).toHaveBeenCalledOnce();
    await controller.retry();
    expect(controller.getSnapshot().error).toBeUndefined();
    controller.setQuery('later');
    controller.dispose();
    await vi.runAllTimersAsync();
    expect(messagesManager.getHistory).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });
});
