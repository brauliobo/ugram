import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, it, vi} from 'vitest';
import {createAvatarUploadStore} from './avatarUpload';

const deferredUpload = ({url} = {}) => {
  let resolve;
  let reject;
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  promise.cancel = vi.fn();
  promise.previewUrl = url;
  promise.addNotifyListener = vi.fn();
  return {promise, reject, resolve};
};

const flushPromises = async() => {
  await Promise.resolve();
  await Promise.resolve();
};

describe('avatar upload store', () => {
  it('publishes the original progress promise through a neutral accessor', () => {
    const store = createAvatarUploadStore();
    const file = deferredUpload();
    const updates = [];
    const unsubscribe = store.avatarUploads.subscribe((uploads) => updates.push(uploads));

    const entry = store.trackAvatarUpload(11, {file: file.promise});

    expect(entry.promise).toBe(file.promise);
    expect(store.getAvatarUpload(11)).toBe(entry);
    expect(store.avatarUploads.getSnapshot().get(11)).toBe(entry);
    expect(updates).toHaveLength(1);
    expect(updates[0].get(11)).toBe(entry);

    unsubscribe();
    file.resolve();
  });

  it('keeps progress visible until every photo and video upload settles', async() => {
    const store = createAvatarUploadStore();
    const file = deferredUpload();
    const video = deferredUpload();
    const updates = [];
    store.avatarUploads.subscribe((uploads) => updates.push(uploads.has(12)));

    const entry = store.trackAvatarUpload(12, {
      file: file.promise,
      video: video.promise
    });
    file.reject(new Error('photo failed'));
    await flushPromises();

    expect(store.getAvatarUpload(12)).toBe(entry);
    expect(updates).toEqual([true]);

    video.resolve();
    await flushPromises();

    expect(store.getAvatarUpload(12)).toBeUndefined();
    expect(updates).toEqual([true, false]);
  });

  it('cancels both uploads once and restores the progress promise cancel method', async() => {
    const store = createAvatarUploadStore();
    const file = deferredUpload();
    const video = deferredUpload();
    const fileCancel = file.promise.cancel;
    const videoCancel = video.promise.cancel;

    store.trackAvatarUpload(13, {
      file: file.promise,
      video: video.promise
    });
    video.promise.cancel();
    video.promise.cancel();

    expect(fileCancel).toHaveBeenCalledOnce();
    expect(videoCancel).toHaveBeenCalledOnce();

    file.resolve();
    video.resolve();
    await flushPromises();

    expect(video.promise.cancel).toBe(videoCancel);
    expect(store.getAvatarUpload(13)).toBeUndefined();
  });

  it('does not let an older upload clear its replacement', async() => {
    const store = createAvatarUploadStore();
    const first = deferredUpload();
    const second = deferredUpload();

    store.trackAvatarUpload(14, {file: first.promise});
    const currentEntry = store.trackAvatarUpload(14, {file: second.promise});
    first.resolve();
    await flushPromises();

    expect(store.getAvatarUpload(14)).toBe(currentEntry);

    second.resolve();
    await flushPromises();
    expect(store.getAvatarUpload(14)).toBeUndefined();
  });

  it('leaves caller-owned object URLs untouched during completion cleanup', async() => {
    const store = createAvatarUploadStore();
    const previewUrl = 'blob:avatar-preview';
    const file = deferredUpload({url: previewUrl});
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL');

    const entry = store.trackAvatarUpload(15, {file: file.promise});
    expect(entry.promise.previewUrl).toBe(previewUrl);

    file.resolve();
    await flushPromises();

    expect(file.promise.previewUrl).toBe(previewUrl);
    expect(revokeObjectURL).not.toHaveBeenCalled();
    revokeObjectURL.mockRestore();
  });

  it('keeps store ownership framework neutral and the consumer lifecycle explicit', () => {
    const storeSource = fs.readFileSync(path.join(process.cwd(), 'src/stores/avatarUpload.js'), 'utf8');
    const consumerSource = fs.readFileSync(path.join(process.cwd(), 'src/components/peerProfileAvatars.js'), 'utf8');
    const watchSource = consumerSource.slice(
      consumerSource.indexOf('watchAvatarUpload()'),
      consumerSource.indexOf('showUploadProgress(promise)')
    );

    expect(storeSource).toContain('from \'@helpers/observableSnapshot\'');
    expect(storeSource).not.toContain('from \'solid-js\'');
    expect(storeSource).not.toContain('from \'vue\'');
    expect(watchSource).toContain('avatarUploads.subscribe(syncUploadProgress)');
    expect(watchSource).toContain('middleware.onDestroy');
    expect(watchSource).toContain('unsubscribe()');
    expect(watchSource).not.toContain('createEffect');
    expect(watchSource).not.toContain('createRoot');
  });
});
