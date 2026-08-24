import { createRoot, createSignal } from 'solid-js';
const [map, setMap] = createRoot(() => createSignal(new Map()));
export const avatarUploads = map;
export function getAvatarUpload(peerId) {
    return map().get(peerId);
}
function setEntry(peerId, entry) {
    setMap((prev) => {
        const next = new Map(prev);
        if (entry)
            next.set(peerId, entry);
        else
            next.delete(peerId);
        return next;
    });
}
// Register a profile-photo upload. `file` is the JPEG (always present); `video`
// is the optional MP4. The bigger of the two (video, if any) drives the visible
// progress; cancelling aborts BOTH.
export function trackAvatarUpload(peerId, promises) {
    var _a, _b, _c, _d;
    const progressSource = promises.video || promises.file;
    if (!progressSource)
        return;
    // Capture the ORIGINAL cancels before overriding — progressSource is one of
    // these promises, so reading its cancel after the override would recurse.
    const fileCancel = (_b = (_a = promises.file) === null || _a === void 0 ? void 0 : _a.cancel) === null || _b === void 0 ? void 0 : _b.bind(promises.file);
    const videoCancel = (_d = (_c = promises.video) === null || _c === void 0 ? void 0 : _c.cancel) === null || _d === void 0 ? void 0 : _d.bind(promises.video);
    // ProgressivePreloader.onClick calls promise.cancel() — make it abort both.
    progressSource.cancel = () => {
        fileCancel === null || fileCancel === void 0 ? void 0 : fileCancel();
        videoCancel === null || videoCancel === void 0 ? void 0 : videoCancel();
    };
    setEntry(peerId, { promise: progressSource });
    Promise.all([promises.file, promises.video].filter(Boolean))
        .catch(() => { })
        .finally(() => setEntry(peerId, null));
}
