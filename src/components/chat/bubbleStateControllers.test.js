import {describe, expect, it, vi} from 'vitest';
import {BACKEND_EVENTS} from '@backend';
import {
  bindMessageForwardability,
  computeMessageForwardability,
  createBooleanController,
  createValueController
} from './bubbleStateControllers';

function createEventSource() {
  const listeners = new Map();
  return {
    addEventListener(event, listener) {
      const entries = listeners.get(event) || new Set();
      entries.add(listener);
      listeners.set(event, entries);
    },
    dispatch(event, value) {
      listeners.get(event)?.forEach(listener => listener(value));
    },
    removeEventListener(event, listener) {
      listeners.get(event)?.delete(listener);
    }
  };
}

describe('neutral bubble state controllers', () => {
  it('publishes arbitrary message projection state without Solid ownership', () => {
    const controller = createValueController({text: 'loading'});
    const listener = vi.fn();
    controller.subscribe(listener);

    controller.set({text: 'verified'});

    expect(controller.get()).toEqual({text: 'verified'});
    expect(controller.accessor()).toEqual({text: 'verified'});
    expect(listener).toHaveBeenCalledWith({text: 'verified'});
  });

  it('publishes summary state without a UI framework owner', () => {
    const controller = createBooleanController();
    const listener = vi.fn();
    const unsubscribe = controller.subscribe(listener);

    controller.toggle();
    controller.set(false);
    unsubscribe();
    controller.set(true);

    expect(listener.mock.calls).toEqual([[true], [false]]);
    expect(controller.accessor()).toBe(true);
  });

  it('computes native forwarding restrictions for users and chats', () => {
    const userPeerId = {isUser: () => true};
    const chatPeerId = {isUser: () => false};
    const base = {_: 'message', pFlags: {}, media: undefined};

    expect(computeMessageForwardability({message: {...base, peerId: userPeerId}, getFullPeer: () => ({pFlags: {}}), getPeer: vi.fn()})).toBe(true);
    expect(computeMessageForwardability({message: {...base, peerId: userPeerId}, getFullPeer: () => ({pFlags: {noforwards_peer_enabled: true}}), getPeer: vi.fn()})).toBe(false);
    expect(computeMessageForwardability({message: {...base, peerId: chatPeerId}, getFullPeer: vi.fn(), getPeer: () => ({pFlags: {noforwards: true}})})).toBe(false);
  });

  it('refreshes chat forwardability and removes event subscriptions with middleware', () => {
    const eventSource = createEventSource();
    const destroyCallbacks = [];
    const peerId = {isUser: () => false, toChatId: () => 42};
    const bubble = document.createElement('div');
    let restricted = false;
    bindMessageForwardability({
      bubble,
      eventSource,
      getFullPeer: vi.fn(),
      getPeer: () => ({pFlags: {noforwards: restricted}}),
      message: {_: 'message', pFlags: {}, peerId},
      middleware: {onDestroy: callback => destroyCallbacks.push(callback)}
    });

    restricted = true;
    eventSource.dispatch(BACKEND_EVENTS.CHAT_UPDATE, 42);
    expect(bubble.classList.contains('no-forwards')).toBe(true);

    destroyCallbacks.forEach(callback => callback());
    restricted = false;
    eventSource.dispatch(BACKEND_EVENTS.CHAT_UPDATE, 42);
    expect(bubble.classList.contains('no-forwards')).toBe(true);
  });

  it('registers into a shared registry without attaching per-bubble eventSource listeners', () => {
    const eventSource = {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    };
    const registry = new Map();
    const destroyCallbacks = [];
    const peerId = {isUser: () => false, toChatId: () => 99};
    const bubble = document.createElement('div');
    let restricted = false;

    bindMessageForwardability({
      bubble,
      eventSource,
      getFullPeer: vi.fn(),
      getPeer: () => ({pFlags: {noforwards: restricted}}),
      message: {_: 'message', pFlags: {}, peerId},
      middleware: {onDestroy: callback => destroyCallbacks.push(callback)},
      registry
    });

    expect(eventSource.addEventListener).not.toHaveBeenCalled();
    expect(registry.has(bubble)).toBe(true);
    expect(bubble.classList.contains('no-forwards')).toBe(false);

    restricted = true;
    registry.forEach((refresh) => refresh());
    expect(bubble.classList.contains('no-forwards')).toBe(true);

    destroyCallbacks.forEach((callback) => callback());
    expect(registry.has(bubble)).toBe(false);
    expect(eventSource.removeEventListener).not.toHaveBeenCalled();
  });
});
