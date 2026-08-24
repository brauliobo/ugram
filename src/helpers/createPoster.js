var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import pause from '@helpers/schedulers/pause';
import { makeMediaSize } from '@helpers/mediaSize';
import scaleMediaElement from '@helpers/canvas/scaleMediaElement';
import preloadVideo from '@helpers/preloadVideo';
import setCurrentTime from '@helpers/dom/setCurrentTime';
// iOS fits the uploaded video thumb into a square box (320), Android keeps the
// frame size as-is; 720 matches the media editor's thumbnail cap and stays
// sharp on retina bubbles (the old 320x240 box crippled portrait videos)
const POSTER_MAX_SIZE = 720;
export function createPosterFromMedia(media) {
    let width, height;
    if (media instanceof HTMLVideoElement) {
        width = media.videoWidth;
        height = media.videoHeight;
    }
    else {
        width = media.naturalWidth;
        height = media.naturalHeight;
    }
    return scaleMediaElement({
        media,
        mediaSize: makeMediaSize(width, height),
        // clamp the box to the source so a smaller video is never upscaled
        boxSize: makeMediaSize(Math.min(width, POSTER_MAX_SIZE), Math.min(height, POSTER_MAX_SIZE)),
        quality: .9
    });
}
export function createPosterFromVideo(video) {
    return new Promise((resolve, reject) => {
        video.onseeked = () => {
            video.onseeked = () => {
                createPosterFromMedia(video).then(resolve);
                video.onseeked = undefined;
            };
            setCurrentTime(video, 0);
        };
        video.onerror = reject;
        setCurrentTime(video, Math.min(video.duration, 1));
    });
}
export function createPosterForVideo(url) {
    return __awaiter(this, void 0, void 0, function* () {
        const video = yield preloadVideo(url);
        return Promise.race([
            pause(2000),
            createPosterFromVideo(video)
        ]);
    });
}
