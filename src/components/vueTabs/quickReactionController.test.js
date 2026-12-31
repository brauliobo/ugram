import {describe, expect, it, vi} from 'vitest';
import {createQuickReactionController} from '@components/vueTabs/quickReactionController';
import {mockBackend} from '@/tests/helpers/mockBackend';
import {BACKEND_EVENTS} from '@backend';

function reaction(value, inactive = false) {
  return {
    _: 'availableReaction',
    pFlags: inactive ? {inactive: true} : {},
    reaction: value,
    title: `Reaction ${value}`
  };
}

function createEventSource() {
  const listeners = new Map();
  return {
    addEventListener: vi.fn((name, listener) => listeners.set(name, listener)),
    emit(name, value) {
      listeners.get(name)?.(value);
    },
    removeEventListener: vi.fn((name) => listeners.delete(name))
  };
}

describe('quick reaction controller', () => {
  it('loads active reactions in server order and reacts to authoritative updates', async() => {
    const eventSource = createEventSource();
    mockBackend({
      reactions: {
        getAvailableReactions: vi.fn(async() => [reaction('👍'), reaction('❤️', true), reaction('🔥')]),
        getQuickReaction: vi.fn(async() => ({_: 'reactionEmoji', emoticon: '👍'})),
        setDefaultReaction: vi.fn()
      }
    });
    const controller = createQuickReactionController({eventSource});

    await expect(controller.load()).resolves.toBe(true);
    expect(controller.getSnapshot()).toMatchObject({
      isLoading: false,
      reactions: [{reaction: '👍'}, {reaction: '🔥'}],
      selectedReaction: '👍'
    });
    eventSource.emit(BACKEND_EVENTS.QUICK_REACTION, {_: 'reactionEmoji', emoticon: '🔥'});
    expect(controller.getSnapshot().selectedReaction).toBe('🔥');

    controller.dispose();
    expect(eventSource.removeEventListener).toHaveBeenCalledWith(BACKEND_EVENTS.QUICK_REACTION, expect.any(Function));
  });

  it('serializes rapid choices so the last selection wins', async() => {
    let resolveFirst;
    const setDefaultReaction = vi.fn()
      .mockImplementationOnce(() => new Promise((resolve) => resolveFirst = resolve))
      .mockResolvedValueOnce(undefined);
    mockBackend({
      reactions: {
        getAvailableReactions: vi.fn(async() => [reaction('👍'), reaction('🔥'), reaction('🎉')]),
        getQuickReaction: vi.fn(async() => reaction('👍')),
        setDefaultReaction
      }
    });
    const controller = createQuickReactionController({eventSource: createEventSource()});
    await controller.load();

    const firstSave = controller.selectReaction('🔥');
    const secondSave = controller.selectReaction('🎉');
    expect(controller.getSnapshot()).toMatchObject({isSaving: true, selectedReaction: '🎉'});
    resolveFirst();
    await Promise.all([firstSave, secondSave]);

    expect(setDefaultReaction.mock.calls).toEqual([
      [{_: 'reactionEmoji', emoticon: '🔥'}],
      [{_: 'reactionEmoji', emoticon: '🎉'}]
    ]);
    expect(controller.getSnapshot()).toMatchObject({isSaving: false, selectedReaction: '🎉'});
  });

  it('rolls back a failed save and exposes load errors without unhandled rejections', async() => {
    const saveError = new Error('save failed');
    const onError = vi.fn();
    const getQuickReaction = vi.fn(async() => reaction('👍'));
    mockBackend({
      reactions: {
        getAvailableReactions: vi.fn(async() => [reaction('👍'), reaction('🔥')]),
        getQuickReaction,
        setDefaultReaction: vi.fn(async() => {
          throw saveError;
        })
      }
    });
    const controller = createQuickReactionController({eventSource: createEventSource(), onError});
    await controller.load();
    await controller.selectReaction('🔥');
    expect(controller.getSnapshot().selectedReaction).toBe('👍');
    expect(onError).toHaveBeenCalledWith(saveError);

    const loadError = new Error('load failed');
    getQuickReaction.mockRejectedValueOnce(loadError);
    await expect(controller.load()).resolves.toBe(false);
    expect(controller.getSnapshot()).toMatchObject({error: loadError, isLoading: false});
  });
});
