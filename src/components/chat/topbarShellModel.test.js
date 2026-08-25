import {createAsyncVerificationGuard, createTopbarShellModel, getTopbarIdentity} from '@components/chat/topbarShellModel';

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
