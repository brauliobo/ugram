var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { IS_CHROMIUM } from '@environment/userAgent';
import deferredPromise from '@helpers/cancellablePromise';
import noop from '@helpers/noop';
import deepEqual from '@helpers/object/deepEqual';
import onMediaLoad from '@helpers/onMediaLoad';
import safePlay from '@helpers/dom/safePlay';
import setCurrentTime from '@helpers/dom/setCurrentTime';
const USE_FIX = IS_CHROMIUM;
export const SHOULD_HANDLE_VIDEO_LEAK = USE_FIX;
export function onVideoLeak(video) {
    return __awaiter(this, void 0, void 0, function* () {
        // console.error('video is stuck', video.src, video, video.paused, videoPlaybackQuality);
        const firstElementChild = video.firstElementChild;
        if (!firstElementChild) {
            video.src = '';
            video.load();
            throw new Error('leak');
        }
        const paused = video.paused;
        firstElementChild.remove();
        video.load();
        if (!video.childElementCount && !video.src) {
            throw new Error('leak');
        }
        if (!paused)
            safePlay(video);
        else
            setCurrentTime(video, 0.0001);
        return handleVideoLeak(video, onMediaLoad(video));
    });
}
export function testVideoLeak(video_1) {
    return __awaiter(this, arguments, void 0, function* (video, isLeak = !video.getVideoPlaybackQuality().totalVideoFrames) {
        if (!isLeak) {
            return;
        }
        return onVideoLeak(video);
    });
}
// * fix new memory leak of chrome
export default function handleVideoLeak(video, loadPromise) {
    return __awaiter(this, void 0, void 0, function* () {
        if (!USE_FIX) {
            return loadPromise;
        }
        const bindPromise = (promise) => {
            promise.then(deferred.resolve.bind(deferred), deferred.reject.bind(deferred));
        };
        const onTimeUpdate = () => bindPromise(testVideoLeak(video));
        const deferred = deferredPromise();
        try {
            yield loadPromise;
        }
        catch (err) {
            onTimeUpdate();
            return;
        }
        if (video.getVideoPlaybackQuality().totalVideoFrames ||
            video.readyState > video.HAVE_METADATA // * video can lose metadata on timeupdate if has no next chunk
        ) {
            deferred.resolve();
            return;
        }
        video.addEventListener('timeupdate', onTimeUpdate, { once: true });
        return deferred;
    });
}
const eventsOrder = [
    // 'timeupdate',
    'seeked',
    'canplay',
    'canplaythrough',
    'seeking'
    // 'play'
];
const eventsOrderLength = eventsOrder.length;
const sawEvents = new WeakMap();
export const leakVideoFallbacks = new WeakMap();
function onVideoLeakListener(e) {
    const { type, target } = e;
    if (!(target instanceof HTMLVideoElement) ||
        target.readyState > target.HAVE_METADATA ||
        target.isSeeking ||
        target.ignoreLeak) {
        return;
    }
    // const needLog = target.parentElement.dataset.docId === '';
    // if(needLog) {
    //   console.log('video event', event/* , target */, target.currentTime, target.duration);
    // }
    let cache = sawEvents.get(target);
    if (!cache) {
        sawEvents.set(target, cache = { events: new Set() });
    }
    if (cache.events.has(type)) {
        return;
    }
    cache.events.add(type);
    if (cache.events.size === eventsOrderLength /*  && event == eventsOrder[eventsOrderLength - 1] */) {
        const events = Array.from(cache.events);
        const index = eventsOrder.indexOf(events[0]);
        const normalized = eventsOrder.slice(index).concat(eventsOrder.slice(0, index));
        if (!deepEqual(events, normalized)) {
            return;
        }
        // console.log('bad video', target.currentTime, target.duration);
        const fallbackCallback = leakVideoFallbacks.get(target);
        if (fallbackCallback) {
            fallbackCallback();
            leakVideoFallbacks.delete(target);
        }
        else {
            onVideoLeak(target).catch(noop);
        }
    }
    // const lastEvent = sawEvents.get(target);
    // if(!lastEvent) {
    //   if(eventsOrder[0] === event) {
    //     sawEvents.set(target, event);
    //   }
    // } else if(lastEvent !== event) {
    //   const lastEventIndex = eventsOrder.indexOf(lastEvent);
    //   const shouldBeEvent = eventsOrder[lastEventIndex + 1];
    //   if(shouldBeEvent === event) { // save event for next check
    //     sawEvents.set(target, event);
    //   } else if(!shouldBeEvent) { // saw all events
    //     onVideoLeak(target).catch(noop);
    //   } else { // wrong event
    //     sawEvents.delete(target);
    //   }
    // }
}
function attachVideoLeakListener(element, event) {
    element.addEventListener(event, onVideoLeakListener, true);
    return () => element.removeEventListener(event, onVideoLeakListener, true);
}
export function attachVideoLeakListeners(element) {
    if (!USE_FIX) {
        return;
    }
    const callbacks = eventsOrder.map((event) => {
        return attachVideoLeakListener(element, event);
    });
    return () => {
        callbacks.forEach((callback) => callback());
    };
}
attachVideoLeakListeners(document);
