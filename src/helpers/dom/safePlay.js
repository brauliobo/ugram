import {canPlayVideoNow, deferVideoPlayback} from '@helpers/idleSuspension';
import noop from '@helpers/noop';

export default function safePlay(media) {
    try {
        if(typeof HTMLVideoElement !== 'undefined' && media instanceof HTMLVideoElement && !canPlayVideoNow(media)) {
            deferVideoPlayback(media);
            return;
        }
        const promise = media.play();
        if(promise instanceof Promise) {
            promise.catch(noop);
        }
    } catch(e) {
        console.error(e);
    }
}
