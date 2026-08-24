var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { getHeavyAnimationPromise } from '@hooks/useHeavyAnimationCheck';
import { getCurrentAccount } from '@lib/accounts/getCurrentAccount';
import { initVideoHls } from '@lib/hls/initVideoHls';
import apiManagerProxy from '@lib/apiManagerProxy';
import clearMediaElementSource from '@helpers/dom/clearMediaElementSource';
function updateStreamInUse(url, inUse) {
    if (url.includes('stream/')) {
        apiManagerProxy.serviceMessagePort.invokeVoid('toggleStreamInUse', { url, inUse, accountNumber: getCurrentAccount() });
    }
}
// const createdVideos: Set<HTMLVideoElement> = new Set();
export default function createVideo({ pip, middleware }) {
    const video = document.createElement('video');
    if (!pip)
        video.disablePictureInPicture = true;
    video.setAttribute('playsinline', 'true');
    // createdVideos.add(video);
    middleware === null || middleware === void 0 ? void 0 : middleware.onDestroy(() => __awaiter(this, void 0, void 0, function* () {
        // createdVideos.delete(video);
        yield getHeavyAnimationPromise();
        clearMediaElementSource(video);
    }));
    let originalSrc = video.src;
    Object.defineProperty(video, 'src', {
        get: () => {
            return originalSrc;
        },
        set: (newValue) => {
            updateStreamInUse(originalSrc, false);
            updateStreamInUse(newValue, true);
            originalSrc = newValue;
            if (newValue.startsWith('hls/')) {
                initVideoHls({ video, src: newValue, middleware: middleware });
            }
            else {
                video.setAttribute('src', newValue);
            }
        }
    });
    return video;
}
// (window as any).createdVideos = createdVideos;
