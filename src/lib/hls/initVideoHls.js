var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import DEBUG from '@config/debug';
import { log } from '@lib/hls/common';
import { hlsInstancesByVideo } from '@lib/hls/hlsInstancesByVideo';
export function initVideoHls(_a) {
    return __awaiter(this, arguments, void 0, function* ({ video, src, middleware }) {
        const { default: Hls } = yield import('hls.js');
        log('initing video hls', src);
        const hls = new Hls({
            debug: DEBUG,
            startLevel: 0,
            testBandwidth: false,
            // autoStartLoad: false
            backBufferLength: 30,
            maxBufferLength: 60,
            maxMaxBufferLength: 60,
            maxFragLookUpTolerance: 0.001,
            maxBufferHole: 1,
            nudgeMaxRetry: 10000
        });
        hlsInstancesByVideo.set(video, hls);
        hls.loadSource(src);
        hls.attachMedia(video);
        middleware === null || middleware === void 0 ? void 0 : middleware.onDestroy(() => {
            log('destroying Hls instance for video', src);
            hls.destroy();
        });
    });
}
