var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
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
    return (options) => __awaiter(this, void 0, void 0, function* () {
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
            return yield promise;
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
    });
}
window.getStreamCached = getStreamCached;
