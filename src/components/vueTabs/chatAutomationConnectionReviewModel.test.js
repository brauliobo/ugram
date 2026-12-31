import {describe, expect, it, vi} from 'vitest';
import {createObservableSnapshot} from '@helpers/observableSnapshot';
import {createChatAutomationConnectionReviewController} from '@components/vueTabs/chatAutomationConnectionReviewModel';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createHarness() {
  const reviewsSource = createObservableSnapshot([{botId: 42, device: 'Browser', location: 'Testland'}]);
  const managers = ((__m) => { mockBackend({business: {...__m.appBusinessManager}}); return __m; })({
    appBusinessManager: {
      confirmBotConnection: vi.fn().mockResolvedValue(true),
      rejectBotConnection: vi.fn().mockResolvedValue(true)
    }
  });
  const onSuccess = vi.fn();
  const onError = vi.fn();
  const controller = createChatAutomationConnectionReviewController({
    reviewsSource,
    managers,
    onSuccess,
    onError
  });
  return {controller, managers, onError, onSuccess, reviewsSource};
}

describe('chat automation connection review controller', () => {
  it('routes confirm and reject actions through the business manager', async() => {
    const harness = createHarness();
    await expect(harness.controller.perform('confirm')).resolves.toBe(true);
    expect(harness.managers.appBusinessManager.confirmBotConnection).toHaveBeenCalledWith(42);
    expect(harness.onSuccess).toHaveBeenCalledWith('confirm');

    harness.reviewsSource.setSnapshot([{botId: 77}]);
    await expect(harness.controller.perform('reject')).resolves.toBe(true);
    expect(harness.managers.appBusinessManager.rejectBotConnection).toHaveBeenCalledWith(77);
    expect(harness.onSuccess).toHaveBeenCalledWith('reject');
    harness.controller.dispose();
  });

  it('serializes actions, reports errors, and disposes subscriptions', async() => {
    let rejectAction;
    const pending = new Promise((_resolve, reject) => rejectAction = reject);
    const harness = createHarness();
    harness.managers.appBusinessManager.confirmBotConnection.mockReturnValue(pending);
    const first = harness.controller.perform('confirm');
    await expect(harness.controller.perform('reject')).resolves.toBe(false);
    rejectAction(new Error('offline'));
    await expect(first).resolves.toBe(false);
    expect(harness.onError).toHaveBeenCalledOnce();
    expect(harness.controller.getSnapshot().processing).toBe(false);
    harness.controller.dispose();
    harness.reviewsSource.setSnapshot([{botId: 99}]);
    expect(harness.controller.getSnapshot().review.botId).toBe(42);
  });
});
