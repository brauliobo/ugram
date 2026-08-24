import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';

export function createAvatarUploadStore() {
  const uploadsSource = createObservableSnapshot(new Map());
  const avatarUploads = createSnapshotAccessor(uploadsSource);

  const getAvatarUpload = (peerId) => avatarUploads().get(peerId);
  const setEntry = (peerId, entry) => {
    uploadsSource.setSnapshot((previous) => {
      const next = new Map(previous);
      if(entry) {
        next.set(peerId, entry);
      }
      else {
        next.delete(peerId);
      }

      return next;
    });
  };

  const clearEntry = (peerId, entry) => {
    if(getAvatarUpload(peerId) === entry) {
      setEntry(peerId, null);
    }
  };

  // Register a profile-photo upload. `file` is the JPEG (always present); `video`
  // is the optional MP4. The bigger of the two (video, if any) drives the visible
  // progress; cancelling aborts both without taking ownership of preview URLs.
  const trackAvatarUpload = (peerId, promises) => {
    const progressSource = promises.video || promises.file;
    if(!progressSource) {
      return;
    }

    const uploads = [...new Set([promises.file, promises.video].filter(Boolean))];
    const originalCancels = uploads
    .map((promise) => promise.cancel?.bind(promise))
    .filter(Boolean);
    const originalProgressCancel = progressSource.cancel;
    let cancelled = false;
    const cancel = () => {
      if(cancelled) {
        return;
      }

      cancelled = true;
      originalCancels.forEach((cancelUpload) => cancelUpload());
    };

    // ProgressivePreloader calls cancel() on the progress promise. Keep that exact
    // promise identity so its progress listeners and any caller-owned preview URL
    // remain valid while routing cancellation to every upload in the pair.
    progressSource.cancel = cancel;
    const entry = {promise: progressSource};
    setEntry(peerId, entry);

    void Promise.allSettled(uploads).then(() => {
      if(progressSource.cancel === cancel) {
        progressSource.cancel = originalProgressCancel;
      }

      clearEntry(peerId, entry);
    });

    return entry;
  };

  return {
    avatarUploads,
    getAvatarUpload,
    trackAvatarUpload
  };
}

const avatarUploadStore = createAvatarUploadStore();

export const avatarUploads = avatarUploadStore.avatarUploads;
export const getAvatarUpload = avatarUploadStore.getAvatarUpload;
export const trackAvatarUpload = avatarUploadStore.trackAvatarUpload;
