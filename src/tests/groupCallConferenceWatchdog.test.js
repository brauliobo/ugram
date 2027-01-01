/*
 * Conference-sync watchdog (Telegram E2E session) + the manager signal it keys off.
 */
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {setTelegramRootScope} from '@/backends/telegram/transport';
import rootScope from '@lib/rootScope';
import {AppGroupCallsManager} from '@lib/appManagers/appGroupCallsManager';
import {createTelegramE2eManager} from '@/backends/telegram/calls/e2eSession';

const FAKE_CALL = {_: 'groupCall', id: '777', access_hash: '888'};

function createFakeWorker() {
  return {
    addEventListener: () => {},
    createZeroBlock: async() => new Uint8Array([1]),
    createSelfAddBlock: async() => new Uint8Array([2]),
    init: async() => ({}),
    terminate: async() => {}
  };
}

async function makeSession({participantsFetched = false} = {}) {
  const invoke = vi.fn(async(manager, method) => {
    if(manager === 'appCallsManager' && method === 'getGroupCallChainBlocks') {
      return {_: 'updates', updates: []};
    }
    if(manager === 'appGroupCallsManager' && method === 'getGroupCallFull') {
      return FAKE_CALL;
    }
    if(manager === 'appGroupCallsManager' && method === 'refreshConferenceParticipants') {
      return participantsFetched;
    }
    return undefined;
  });
  const e2eManager = createTelegramE2eManager(invoke, {createWorker: createFakeWorker});
  const session = await e2eManager.openFrameCrypto({
    callId: '777',
    ref: {_: 'inputGroupCall', id: '777', access_hash: '888'},
    kind: 'group'
  });
  return {session, invoke};
}

describe('Telegram E2E session — conference-sync watchdog', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    self.__conferenceBug = undefined;
    self.__conferenceBugs = [];
    rootScope.myId = 101;
    setTelegramRootScope(rootScope);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('forces recovery + reports a bug when a poller has not reached the server', async() => {
    const {session, invoke} = await makeSession({participantsFetched: false});
    invoke.mockClear();

    await vi.advanceTimersByTimeAsync(20000);

    expect(invoke).toHaveBeenCalledWith('appGroupCallsManager', 'saveGroupCall', [FAKE_CALL]);
    expect(invoke).toHaveBeenCalledWith('appGroupCallsManager', 'getGroupCallFull', ['777', true]);
    expect(invoke).toHaveBeenCalledWith('appGroupCallsManager', 'refreshConferenceParticipants', ['777']);
    expect(self.__conferenceBug?.reason).toMatch(/stalled/i);
    expect(self.__conferenceBugs.length).toBeGreaterThanOrEqual(1);
    await session.dispose();
  });

  it('does nothing while pollers are fresh', async() => {
    const {session, invoke} = await makeSession({participantsFetched: true});
    invoke.mockClear();

    await vi.advanceTimersByTimeAsync(10000);
    expect(invoke).not.toHaveBeenCalledWith('appGroupCallsManager', 'saveGroupCall', expect.anything());
    expect(self.__conferenceBug).toBeUndefined();
    await session.dispose();
  });

  it('does nothing after the session is disposed', async() => {
    const {session, invoke} = await makeSession();
    invoke.mockClear();
    await session.dispose();

    await vi.advanceTimersByTimeAsync(20000);
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe('AppGroupCallsManager.refreshConferenceParticipants — silent-bail signal', () => {
  it('resolves false when the call is not cached (so the watchdog can detect the stall)', async() => {
    const manager = new AppGroupCallsManager();
    Object.assign(manager, {
      groupCalls: new Map(),
      log: Object.assign(() => {}, {warn: () => {}, error: () => {}, info: () => {}, debug: () => {}})
    });
    await expect(manager.refreshConferenceParticipants('not-cached')).resolves.toBe(false);
  });
});
