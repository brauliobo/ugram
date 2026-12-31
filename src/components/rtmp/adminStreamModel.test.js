import {createAdminStreamController} from '@components/rtmp/adminStreamModel';
import {mockBackend} from '@/tests/helpers/mockBackend';

describe('admin stream controller', () => {
  it('loads stream credentials through the group-call service', async() => {
    const fetchRtmpUrl = vi.fn(() => Promise.resolve({url: 'rtmp://server/live', key: 'secret-key'}));
    mockBackend({calls: {fetchRtmpUrl}});
    const controller = createAdminStreamController({peerId: 42});
    const snapshots = [];
    controller.subscribe((snapshot) => snapshots.push(snapshot));

    await controller.load();

    expect(fetchRtmpUrl).toHaveBeenCalledWith(42);
    expect(controller.getSnapshot()).toMatchObject({
      url: 'rtmp://server/live',
      streamKey: 'secret-key',
      isLoading: false,
      error: undefined
    });
    expect(snapshots.at(-1)).toEqual(controller.getSnapshot());
    controller.dispose();
  });

  it('ignores late results after disposal', async() => {
    let resolveRequest;
    mockBackend({
      calls: {
        fetchRtmpUrl: vi.fn(() => new Promise((resolve) => { resolveRequest = resolve; }))
      }
    });
    const controller = createAdminStreamController({peerId: 7});
    const listener = vi.fn();
    controller.subscribe(listener);
    const request = controller.load();
    controller.dispose();
    resolveRequest({url: 'late', key: 'late'});
    await request;

    expect(listener).toHaveBeenCalledTimes(2);
    expect(controller.getSnapshot().url).toBe('');
  });

  it('publishes service errors while keeping the panel usable', async() => {
    const error = new Error('unavailable');
    const onError = vi.fn();
    mockBackend({
      calls: {
        fetchRtmpUrl: vi.fn(() => Promise.reject(error))
      }
    });
    const controller = createAdminStreamController({peerId: 8, onError});

    await controller.load();

    expect(onError).toHaveBeenCalledWith(error);
    expect(controller.getSnapshot()).toMatchObject({isLoading: false, error});
    controller.dispose();
  });
});
