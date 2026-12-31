import {createAdminStreamController} from '@components/rtmp/adminStreamModel';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createManagers(result = {url: 'rtmp://server/live', key: 'secret-key'}) {
  return ((__m) => { mockBackend({calls: {...__m.appGroupCallsManager, ...(__m.appGroupCallsManager?.saveApiParticipant ? {saveParticipant: __m.appGroupCallsManager.saveApiParticipant} : {})}}); return __m; })({
    appGroupCallsManager: {
      fetchRtmpUrl: vi.fn(() => Promise.resolve(result))
    }
  });
}

describe('admin stream controller', () => {
  it('loads stream credentials through the group-call manager', async () => {
    const managers = createManagers();
    const controller = createAdminStreamController({peerId: 42, managers});
    const snapshots = [];
    controller.subscribe((snapshot) => snapshots.push(snapshot));

    await controller.load();

    expect(managers.appGroupCallsManager.fetchRtmpUrl).toHaveBeenCalledWith(42);
    expect(controller.getSnapshot()).toMatchObject({
      url: 'rtmp://server/live',
      streamKey: 'secret-key',
      isLoading: false,
      error: undefined
    });
    expect(snapshots.at(-1)).toEqual(controller.getSnapshot());
    controller.dispose();
  });

  it('ignores late results after disposal', async () => {
    let resolveRequest;
    const managers = ((__m) => { mockBackend({calls: {...__m.appGroupCallsManager, ...(__m.appGroupCallsManager?.saveApiParticipant ? {saveParticipant: __m.appGroupCallsManager.saveApiParticipant} : {})}}); return __m; })({
      appGroupCallsManager: {
        fetchRtmpUrl: vi.fn(() => new Promise((resolve) => { resolveRequest = resolve; }))
      }
    });
    const controller = createAdminStreamController({peerId: 7, managers});
    const listener = vi.fn();
    controller.subscribe(listener);
    const request = controller.load();
    controller.dispose();
    resolveRequest({url: 'late', key: 'late'});
    await request;

    expect(listener).toHaveBeenCalledTimes(2);
    expect(controller.getSnapshot().url).toBe('');
  });

  it('publishes manager errors while keeping the panel usable', async () => {
    const error = new Error('unavailable');
    const onError = vi.fn();
    const managers = ((__m) => { mockBackend({calls: {...__m.appGroupCallsManager, ...(__m.appGroupCallsManager?.saveApiParticipant ? {saveParticipant: __m.appGroupCallsManager.saveApiParticipant} : {})}}); return __m; })({
      appGroupCallsManager: {
        fetchRtmpUrl: vi.fn(() => Promise.reject(error))
      }
    });
    const controller = createAdminStreamController({peerId: 8, managers, onError});

    await controller.load();

    expect(onError).toHaveBeenCalledWith(error);
    expect(controller.getSnapshot()).toMatchObject({isLoading: false, error});
    controller.dispose();
  });
});
