import {describe, expect, it, vi} from 'vitest';
import {
  createAsyncVerificationGuard,
  createTopbarShellModel,
  getTopbarIdentity,
  subscribeHistoryCounter
} from '@components/chat/topbarShellModel';

function deferred() {
  let resolve;
  const promise = new Promise((done) => resolve = done);
  return {promise, resolve};
}

describe('chat topbar shell model', () => {
  it('guards asynchronous button results by generation and peer/topic identity', async() => {
    const chat = {peerId: 10, threadId: 1, monoforumThreadId: 0, type: 'chat'};
    const first = deferred();
    const second = deferred();
    const staleElement = document.createElement('button');
    const currentElement = document.createElement('button');
    staleElement.classList.add('hide');
    currentElement.classList.add('hide');
    const guard = createAsyncVerificationGuard(() => getTopbarIdentity(chat));

    const staleRun = guard.verify([{element: staleElement, verify: () => first.promise}]);
    chat.threadId = 2;
    const currentRun = guard.verify([{element: currentElement, verify: () => second.promise}]);
    first.resolve(true);
    await staleRun;
    expect(staleElement.classList.contains('hide')).toBe(true);
    second.resolve(true);
    await currentRun;
    expect(currentElement.classList.contains('hide')).toBe(false);
  });

  it('includes same-peer topic and monoforum thread state in pinned identity', () => {
    const chat = {peerId: 10, threadId: 1, monoforumThreadId: 0, type: 'chat'};
    const first = getTopbarIdentity(chat);
    chat.threadId = 2;
    expect(getTopbarIdentity(chat)).not.toBe(first);
    chat.monoforumThreadId = 3;
    expect(getTopbarIdentity(chat)).not.toBe('10:2:0:chat');
  });

  it('invalidates an in-flight verification during teardown', async() => {
    const pending = deferred();
    const element = document.createElement('button');
    element.classList.add('hide');
    const guard = createAsyncVerificationGuard(() => '10:1:chat');
    const verification = guard.verify([{element, verify: () => pending.promise}]);

    guard.invalidate();
    pending.resolve(true);
    await verification;

    expect(element.classList.contains('hide')).toBe(true);
  });

  it('keeps semantic shell actions framework neutral', () => {
    const activateBack = vi.fn();
    const activateProfile = vi.fn();
    const model = createTopbarShellModel({activateBack, activateProfile});
    model.activateBack();
    model.activateProfile();
    expect(activateBack).toHaveBeenCalledOnce();
    expect(activateProfile).toHaveBeenCalledOnce();
  });
});

function createHarness(initial) {
  let listener;
  const unsubscribe = vi.fn();
  const cleanup = vi.fn();
  const accessor = {
    getSnapshot: () => initial,
    subscribe: vi.fn((nextListener) => {
      listener = nextListener;
      return unsubscribe;
    })
  };
  const middleware = {onClean: cleanup};
  return {
    accessor,
    cleanup,
    emit(value) {
      listener(value);
    },
    middleware,
    unsubscribe
  };
}

describe('chat topbar history counter subscription', () => {
  it('keeps Loading until an unfetched storage emits', () => {
    const harness = createHarness({count: 4, wasFetched: false});
    const onCount = vi.fn();
    subscribeHistoryCounter({...harness, displayLoading: true, onCount});

    expect(onCount).not.toHaveBeenCalled();
    harness.emit({count: 4, wasFetched: false});
    expect(onCount).not.toHaveBeenCalled();
    harness.emit({count: 4, wasFetched: true});
    expect(onCount).toHaveBeenCalledWith(4);
  });

  it('renders an already fetched count immediately and applies minusFirst', () => {
    const harness = createHarness({count: 4, wasFetched: true});
    const onCount = vi.fn();
    subscribeHistoryCounter({...harness, displayLoading: true, minusFirst: true, onCount});
    expect(onCount).toHaveBeenCalledOnce();
    expect(onCount).toHaveBeenCalledWith(3);
  });

  it('preserves a caller seed without displayLoading until a relevant emission', () => {
    const harness = createHarness({count: 4, wasFetched: true});
    const onCount = vi.fn();
    subscribeHistoryCounter({...harness, displayLoading: false, onCount});

    expect(onCount).not.toHaveBeenCalled();
    harness.emit({count: 4, wasFetched: true, maxId: 9});
    expect(onCount).not.toHaveBeenCalled();
    harness.emit({count: 5, wasFetched: true});
    expect(onCount).toHaveBeenCalledWith(5);
  });

  it('registers and runs the accessor cleanup', () => {
    const harness = createHarness({count: 1, wasFetched: false});
    const result = subscribeHistoryCounter({...harness, onCount: vi.fn()});
    expect(harness.cleanup).toHaveBeenCalledWith(harness.unsubscribe);
    expect(result).toBe(harness.unsubscribe);
    harness.cleanup.mock.calls[0][0]();
    expect(harness.unsubscribe).toHaveBeenCalledOnce();
  });
});
