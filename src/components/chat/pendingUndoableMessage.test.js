import {describe, expect, it, vi} from 'vitest';
import createPendingUndoableMessage from './pendingUndoableMessage';

vi.mock('@stores/stars', () => ({
  setReservedStars: vi.fn((update) => update(10))
}));

describe('pending undoable messages', () => {
  it('keeps getter/setter contracts without Solid state', () => {
    const pending = createPendingUndoableMessage();
    pending.setMessageCount((value) => value + 2);
    pending.setSendTime(42);
    pending.setReserved(5);
    expect(pending.messageCount()).toBe(2);
    expect(pending.sendTime()).toBe(42);
    expect(pending.reserved()).toBe(5);
    pending.resetGlobalReserved();
    pending.reset();
    expect(pending.messageCount()).toBe(0);
    expect(pending.sendTime()).toBe(0);
    expect(pending.reserved()).toBe(0);
  });

  it('aborts and disposes repeatably', () => {
    const pending = createPendingUndoableMessage();
    const listener = vi.fn();
    pending.signal.addEventListener('abort', listener);
    pending.abort();
    pending.abort();
    expect(listener).toHaveBeenCalledOnce();
    expect(pending.signal.aborted).toBe(true);
    pending.dispose();
    pending.dispose();
    expect(pending.messageCount()).toBe(0);
  });
});
