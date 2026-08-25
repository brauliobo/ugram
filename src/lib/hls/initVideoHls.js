import DEBUG from '@config/debug';
import {log} from '@lib/hls/common';
import {hlsInstancesByVideo} from '@lib/hls/hlsInstancesByVideo';
export async function initVideoHls({video, src, middleware}) {
    const {default: Hls} = await import('hls.js');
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
}
