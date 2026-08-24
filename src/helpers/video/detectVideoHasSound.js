var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import clearMediaElementSource from '@helpers/dom/clearMediaElementSource';
/**
 * Best-effort detection of whether a video contains an audio track.
 *
 * Strategy:
 * 1. Firefox: `audioTracks.length > 0` (when enabled) or the legacy `mozHasAudio`.
 * 2. Chromium/WebKit: `webkitAudioDecodedByteCount` — requires the video to have
 *    actually been played for the counter to advance, so we play it muted briefly.
 * 3. If none of the indicators are available, we conservatively return `true`.
 *
 * Accepts either a `Blob`/`File` (a temporary `<video>` is created and disposed of)
 * or an already-loaded `HTMLVideoElement` (reused in place — caller keeps ownership).
 */
export default function detectVideoHasSound(source) {
    return __awaiter(this, void 0, void 0, function* () {
        if (source instanceof HTMLVideoElement) {
            return probeVideoElementHasSound(source);
        }
        const url = URL.createObjectURL(source);
        const video = document.createElement('video');
        video.src = url;
        video.muted = true;
        video.playsInline = true;
        video.preload = 'auto';
        try {
            yield new Promise((resolve, reject) => {
                const cleanup = () => {
                    video.removeEventListener('loadedmetadata', onLoaded);
                    video.removeEventListener('error', onError);
                };
                const onLoaded = () => { cleanup(); resolve(); };
                const onError = () => { cleanup(); reject(new Error('Failed to load video for sound detection')); };
                video.addEventListener('loadedmetadata', onLoaded);
                video.addEventListener('error', onError);
            });
            return yield probeVideoElementHasSound(video);
        }
        finally {
            clearMediaElementSource(video);
            URL.revokeObjectURL(url);
        }
    });
}
function probeVideoElementHasSound(video) {
    return __awaiter(this, void 0, void 0, function* () {
        // Firefox path.
        const audioTracks = video.audioTracks;
        if (audioTracks && typeof audioTracks.length === 'number') {
            return audioTracks.length > 0;
        }
        if (typeof video.mozHasAudio === 'boolean') {
            return video.mozHasAudio;
        }
        // Chromium/WebKit path: needs playback to start so the byte counter advances.
        if ('webkitAudioDecodedByteCount' in video) {
            const wasPaused = video.paused;
            const previousMuted = video.muted;
            video.muted = true;
            try {
                yield video.play().catch(() => { });
                yield new Promise((resolve) => {
                    const onTimeUpdate = () => {
                        video.removeEventListener('timeupdate', onTimeUpdate);
                        resolve();
                    };
                    video.addEventListener('timeupdate', onTimeUpdate);
                    setTimeout(() => {
                        video.removeEventListener('timeupdate', onTimeUpdate);
                        resolve();
                    }, 400);
                });
            }
            finally {
                if (wasPaused)
                    video.pause();
                video.muted = previousMuted;
            }
            const decoded = video.webkitAudioDecodedByteCount;
            if (typeof decoded === 'number')
                return decoded > 0;
        }
        // Unknown engine — assume the safer answer (has sound).
        return true;
    });
}
