import {describe, expect, it, vi} from 'vitest';
import {createPrivacyProfilePhotoController} from '@components/vueTabs/privacyProfilePhotoController';
import {mockBackend} from '@/tests/helpers/mockBackend';
import {BACKEND_EVENTS} from '@backend';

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

function pendingProgress() {
  let reject;
  const progress = new Promise((_, rejectPromise) => reject = rejectPromise);
  progress.cancel = vi.fn(() => reject(new Error('cancelled')));
  return progress;
}

describe('privacy profile photo controller', () => {
  it('loads and refreshes only for the current user', async() => {
    const fallback = {_: 'photo', id: 42};
    const eventSource = createEventSource();
    const getProfile = vi.fn(async() => ({fallback_photo: fallback}));
    mockBackend({
      profile: {
        clearFallbackProfilePhoto: vi.fn(),
        getProfile
      }
    });
    const controller = createPrivacyProfilePhotoController({eventSource, myUserId: 7});

    await expect(controller.refresh()).resolves.toBe(true);
    expect(controller.getSnapshot()).toMatchObject({fallback, isLoading: false});
    eventSource.emit(BACKEND_EVENTS.USER_FULL_UPDATE, 8);
    expect(getProfile).toHaveBeenCalledTimes(1);
    eventSource.emit(BACKEND_EVENTS.USER_FULL_UPDATE, 7);
    await vi.waitFor(() => expect(getProfile).toHaveBeenCalledTimes(2));

    controller.dispose();
    expect(eventSource.removeEventListener).toHaveBeenCalledWith(BACKEND_EVENTS.USER_FULL_UPDATE, expect.any(Function));
  });

  it('owns upload cancellation and ignores profile refreshes while uploading', async() => {
    const eventSource = createEventSource();
    const getProfile = vi.fn(async() => ({fallback_photo: undefined}));
    mockBackend({
      profile: {
        clearFallbackProfilePhoto: vi.fn(),
        getProfile
      }
    });
    const controller = createPrivacyProfilePhotoController({eventSource, myUserId: 7});
    await controller.refresh();
    const progress = pendingProgress();

    expect(controller.beginUpload(progress)).toBe(true);
    expect(controller.getSnapshot()).toMatchObject({isUploading: true, uploadProgress: progress});
    eventSource.emit(BACKEND_EVENTS.USER_FULL_UPDATE, 7);
    expect(getProfile).toHaveBeenCalledTimes(1);
    expect(controller.cancelUpload()).toBe(true);
    expect(progress.cancel).toHaveBeenCalledOnce();
    await expect(progress).rejects.toThrow('cancelled');
    expect(controller.getSnapshot()).toMatchObject({isUploading: false, uploadProgress: undefined});
  });

  it('removes a fallback optimistically and reports service failures', async() => {
    const fallback = {_: 'photo', id: 42};
    const error = new Error('remove failed');
    const onError = vi.fn();
    mockBackend({
      profile: {
        clearFallbackProfilePhoto: vi.fn()
          .mockRejectedValueOnce(error)
          .mockResolvedValueOnce(undefined),
        getProfile: vi.fn()
          .mockResolvedValueOnce({fallback_photo: fallback})
          .mockResolvedValue({fallback_photo: undefined})
      }
    });
    const controller = createPrivacyProfilePhotoController({
      eventSource: createEventSource(),
      myUserId: 7,
      onError
    });
    await controller.refresh();

    await expect(controller.removeFallback()).resolves.toBe(false);
    expect(controller.getSnapshot()).toMatchObject({fallback, isRemoving: false});
    expect(onError).toHaveBeenCalledWith(error);
    await expect(controller.removeFallback()).resolves.toBe(true);
    expect(controller.getSnapshot().fallback).toBeUndefined();
  });

  it('surfaces load failures and cancels in-flight uploads on disposal', async() => {
    const error = new Error('load failed');
    const onError = vi.fn();
    mockBackend({
      profile: {
        clearFallbackProfilePhoto: vi.fn(),
        getProfile: vi.fn(async() => {
          throw error;
        })
      }
    });
    const controller = createPrivacyProfilePhotoController({
      eventSource: createEventSource(),
      myUserId: 7,
      onError
    });
    await expect(controller.refresh()).resolves.toBe(false);
    expect(controller.getSnapshot()).toMatchObject({error, isLoading: false});
    expect(onError).toHaveBeenCalledWith(error);

    const progress = pendingProgress();
    controller.beginUpload(progress);
    controller.dispose();
    expect(progress.cancel).toHaveBeenCalledOnce();
    await expect(progress).rejects.toThrow('cancelled');
  });
});
