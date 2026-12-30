import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, it, vi} from 'vitest';
import {createBotConnectionReviewsSource} from './chatAutomation';

const deferred = () => {
  let reject;
  let resolve;
  const promise = new Promise((resolvePromise, rejectPromise) => {
    reject = rejectPromise;
    resolve = resolvePromise;
  });
  return {promise, reject, resolve};
};

const flushPromises = () => new Promise((resolve) => queueMicrotask(resolve));

const createHarness = () => {
  const request = deferred();
  let listener;
  const unsubscribe = vi.fn();
  const getCurrent = vi.fn(() => request.promise);
  const subscribe = vi.fn((nextListener) => {
    listener = nextListener;
    return unsubscribe;
  });
  const source = createBotConnectionReviewsSource({getCurrent, subscribe});

  return {
    getCurrent,
    request,
    source,
    subscribe,
    unsubscribe,
    dispatch(reviews) {
      listener(reviews);
    }
  };
};

describe('chat automation review store', () => {
  it('starts lazily once and preserves review identity', async() => {
    const harness = createHarness();
    const review = {botId: 11, device: 'Desktop'};
    const reviews = [review];

    expect(harness.getCurrent).not.toHaveBeenCalled();
    expect(harness.source.getSnapshot()).toEqual([]);
    expect(harness.source.getSnapshot()).toEqual([]);
    expect(harness.getCurrent).toHaveBeenCalledOnce();
    expect(harness.subscribe).toHaveBeenCalledOnce();

    harness.request.resolve(reviews);
    await flushPromises();

    expect(harness.source.getSnapshot()).toBe(reviews);
    expect(harness.source.getSnapshot()[0]).toBe(review);
  });

  it('publishes updates in listener order and deduplicates identical snapshots', () => {
    const harness = createHarness();
    const reviews = [{botId: 11}];
    const updates = [];
    harness.source.subscribe((value) => updates.push(['first', value]));
    harness.source.subscribe((value) => updates.push(['second', value]));

    harness.dispatch(reviews);
    harness.dispatch(reviews);
    harness.dispatch([{botId: 11}]);

    expect(updates).toEqual([
      ['first', reviews],
      ['second', reviews]
    ]);
  });

  it('does not notify when initial empty reviews match the initial snapshot', async() => {
    const harness = createHarness();
    const listener = vi.fn();
    harness.source.subscribe(listener);

    harness.request.resolve([]);
    await flushPromises();

    expect(listener).not.toHaveBeenCalled();
  });

  it('keeps an event update when the initial request resolves later', async() => {
    const harness = createHarness();
    const eventReviews = [{botId: 12}];
    harness.source.getSnapshot();

    harness.dispatch(eventReviews);
    harness.request.resolve([{botId: 13}]);
    await flushPromises();

    expect(harness.source.getSnapshot()).toBe(eventReviews);
  });

  it('ignores background failures without changing the initial snapshot', async() => {
    const harness = createHarness();
    const initial = harness.source.getSnapshot();

    harness.request.reject(new Error('temporary failure'));
    await flushPromises();

    expect(harness.source.getSnapshot()).toBe(initial);
  });

  it('tears down event ownership and invalidates in-flight requests', async() => {
    const harness = createHarness();
    const updates = [];
    harness.source.subscribe((value) => updates.push(value));

    harness.source.dispose();
    harness.source.dispose();
    harness.request.resolve([{botId: 14}]);
    await flushPromises();

    expect(harness.unsubscribe).toHaveBeenCalledOnce();
    expect(updates).toEqual([]);
    expect(harness.source.getSnapshot()).toEqual([]);
    expect(harness.getCurrent).toHaveBeenCalledOnce();
  });

  it('keeps the store neutral and consumed by the neutral sidebar controller without Solid', () => {
    const storeSource = fs.readFileSync(path.join(process.cwd(), 'src/stores/chatAutomation.js'), 'utf8');
    const controllerSource = fs.readFileSync(path.join(process.cwd(), 'src/components/sidebarLeft/pendingSuggestionController.js'), 'utf8');

    expect(fs.existsSync(path.join(process.cwd(), 'src/helpers/solid/useBotConnectionReviews.js'))).toBe(false);
    expect(storeSource).toContain('from \'@helpers/observableSnapshot\'');
    expect(storeSource).not.toMatch(/solid-js|createSignal|createRoot|from 'vue'/);
    expect(storeSource).not.toMatch(/finishPeerChange|setPeer|invokeApi|getState\s*\(/);
    expect(controllerSource).toContain('from \'@stores/chatAutomation\'');
    expect(controllerSource).not.toContain('from \'solid-js\'');
  });
});
