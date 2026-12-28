import {createDownloadsRegistry, DOWNLOAD_STATUS} from '@lib/downloadsRegistry';
import {
  createDownloadsModel,
  DOWNLOAD_FILTERS,
  formatDownloadStatusText,
  getDownloadProgressPercent
} from '@components/vueTabs/downloadsModel';

describe('downloadsRegistry & downloadsModel', () => {
  it('tracks download lifecycle: start, progress, complete, fail, cancel, retry', () => {
    const registry = createDownloadsRegistry({maxSize: 10});
    const cancelSpy = vi.fn();
    const retrySpy = vi.fn();

    registry.start({
      id: 'doc-1',
      fileName: 'doc-1.pdf',
      displayName: 'Quarterly Report.pdf',
      size: 1000,
      peerId: 12345,
      mid: 99,
      cancel: cancelSpy,
      retry: retrySpy
    });

    expect(registry.getSnapshot().activeCount).toBe(1);
    expect(registry.get('doc-1')).toMatchObject({
      status: DOWNLOAD_STATUS.DOWNLOADING,
      progress: 0,
      canCancel: true,
      canRetry: false
    });

    registry.updateProgress('doc-1.pdf', {done: 500, total: 1000});
    expect(registry.get('doc-1').loaded).toBe(500);
    expect(registry.get('doc-1').progress).toBe(0.5);

    expect(registry.cancel('doc-1')).toBe(true);
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(registry.get('doc-1')).toMatchObject({
      status: DOWNLOAD_STATUS.CANCELED,
      canCancel: false,
      canRetry: true
    });

    expect(registry.retry('doc-1')).toBe(true);
    expect(retrySpy).toHaveBeenCalledTimes(1);
    expect(registry.get('doc-1').status).toBe(DOWNLOAD_STATUS.DOWNLOADING);

    registry.fail('doc-1', new Error('Network offline'));
    expect(registry.get('doc-1')).toMatchObject({
      status: DOWNLOAD_STATUS.FAILED,
      error: 'Network offline',
      canRetry: true
    });

    registry.complete('doc-1', {size: 1000});
    expect(registry.get('doc-1')).toMatchObject({
      status: DOWNLOAD_STATUS.COMPLETED,
      progress: 1,
      loaded: 1000
    });
  });

  it('bounds history with LRU eviction while pinning active downloads', () => {
    const registry = createDownloadsRegistry({maxSize: 2});

    registry.start({id: 'active-1', fileName: 'active-1.bin', size: 500});
    registry.start({id: 'done-1', fileName: 'done-1.bin', size: 100});
    registry.complete('done-1');
    registry.start({id: 'done-2', fileName: 'done-2.bin', size: 200});
    registry.complete('done-2');

    const ids = registry.getSnapshot().items.map((item) => item.id);
    expect(ids).toContain('active-1');
    expect(ids).toContain('done-2');
    expect(ids).not.toContain('done-1');
  });

  it('filters, searches, formats status, jumps to message, and clears completed', () => {
    const registry = createDownloadsRegistry({maxSize: 20});
    const openMessage = vi.fn();
    const model = createDownloadsModel({registry, onOpenMessage: openMessage});

    registry.start({
      id: 'a',
      fileName: 'a.mp4',
      displayName: 'Demo Video.mp4',
      size: 2048,
      peerId: 555,
      mid: 42,
      cancel: vi.fn()
    });
    registry.updateProgress('a', {done: 1024, total: 2048});

    registry.start({
      id: 'b',
      fileName: 'b.png',
      displayName: 'Screenshot.png',
      size: 1024,
      peerId: 777,
      mid: 88
    });
    registry.complete('b');

    registry.start({
      id: 'c',
      fileName: 'c.zip',
      displayName: 'Archive.zip',
      size: 4096,
      retry: vi.fn()
    });
    registry.fail('c', new Error('TIMEOUT'));

    expect(model.getSnapshot().counts).toEqual({
      all: 3,
      active: 1,
      completed: 1,
      failed: 1
    });

    // Active downloads sort first.
    expect(model.getSnapshot().items[0].id).toBe('a');
    expect(getDownloadProgressPercent(model.getSnapshot().items[0])).toBe(50);
    expect(formatDownloadStatusText(model.getSnapshot().items[0])).toContain('50%');

    model.setFilter(DOWNLOAD_FILTERS.COMPLETED);
    expect(model.getSnapshot().items.map((item) => item.id)).toEqual(['b']);

    model.setFilter(DOWNLOAD_FILTERS.FAILED);
    expect(model.getSnapshot().items.map((item) => item.id)).toEqual(['c']);

    model.setFilter(DOWNLOAD_FILTERS.ALL);
    model.setQuery('video');
    expect(model.getSnapshot().items.map((item) => item.id)).toEqual(['a']);

    model.setQuery('');
    expect(model.jumpToMessage(registry.get('b'))).toBe(true);
    expect(openMessage).toHaveBeenCalledWith({peerId: 777, lastMsgId: 88});

    expect(model.clearCompleted()).toBe(1);
    expect(model.getSnapshot().counts.completed).toBe(0);
    expect(model.getSnapshot().counts.active).toBe(1);
    expect(model.getSnapshot().counts.failed).toBe(1);

    model.dispose();
  });
});
