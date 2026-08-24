var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import deferredPromise from '@helpers/cancellablePromise';
import createVideo from '@helpers/dom/createVideo';
import handleVideoLeak from '@helpers/dom/handleVideoLeak';
import onMediaLoad from '@helpers/onMediaLoad';
const weakRefs = [];
// TODO: The video nodes themselves remain references somewhere, but they're src is cleaned up WTF
window.derefMediaEditorVideos = () => {
    console.log('Dereffed weak refs ::>> ', weakRefs.map(r => r.deref()));
};
export default function createVideoForDrawing(mediaSrc_1) {
    return __awaiter(this, arguments, void 0, function* (mediaSrc, options = {}) {
        var _a, _b, _c;
        const currentTime = (_a = options.currentTime) !== null && _a !== void 0 ? _a : 0;
        const waitToSeek = (_b = options.waitToSeek) !== null && _b !== void 0 ? _b : true;
        const muted = (_c = options.muted) !== null && _c !== void 0 ? _c : true;
        const video = createVideo({ pip: false, middleware: options.middleware });
        video.src = mediaSrc;
        video.autoplay = true;
        video.controls = false;
        video.muted = true; // prevent sound playing while we're waiting for metadata
        weakRefs.push(new WeakRef(video));
        let timeout;
        video.addEventListener('timeupdate', () => {
            video.pause();
        }, { once: true });
        // Theoretically we should not have any errors here as this is handled in the media popup
        try {
            const promise = onMediaLoad(video);
            yield handleVideoLeak(video, promise);
            if (waitToSeek) {
                const deferred = deferredPromise();
                video.addEventListener('seeked', () => void deferred.resolve(), { once: true });
                timeout = self.setTimeout(() => deferred.resolve(), 500); // just in case
                video.currentTime = video.duration * currentTime;
                yield deferred;
                self.clearTimeout(timeout);
            }
        }
        catch (e) {
            console.error(e);
        }
        if (!muted)
            video.muted = false;
        return video;
    });
}
