import getScreenStream from '@lib/calls/helpers/getScreenStream';
import getStream from '@lib/calls/helpers/getStream';
/**
 * ! Use multiple constraints together only with first invoke
 */
export default function getStreamCached() {
    const _cache = {
        main: {},
        screen: {}
    };
    return async (options) => {
        const { isScreen, constraints } = options;
        const cache = _cache[isScreen ? 'screen' : 'main'];
        let promise = cache[constraints.audio ? 'audio' : 'video'];
        if (!promise) {
            promise = (isScreen ? getScreenStream : getStream)(constraints, options.muted);
            if (constraints.audio && !cache.audio)
                cache.audio = promise.finally(() => cache.audio = undefined);
            if (constraints.video && !cache.video)
                cache.video = promise.finally(() => cache.video = undefined);
        }
        try {
            return await promise;
            /* let out: Partial<{
              audio: MediaStream,
              video: MediaStream
            }> = {};
      
            await Promise.all([
              constraints.audio && cache.audio.then((stream) => out.audio = stream),
              constraints.video && cache.video.then((stream) => out.video = stream)
            ].filter(Boolean));
      
            return out; */
        }
        catch (err) {
            throw err;
        }
    };
}
window.getStreamCached = getStreamCached;
