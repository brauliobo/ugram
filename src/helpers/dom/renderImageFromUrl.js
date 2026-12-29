import onMediaLoad from '@helpers/onMediaLoad';
import {beginLoadedURLLoad, finishLoadedURLLoad, forgetLoadedURL, hasLoadedURL} from '@helpers/dom/loadedUrlCache';
import {isObjectURL} from '@helpers/objectUrlUtils';
const set = (elem, url) => {
    if(elem instanceof HTMLImageElement || elem instanceof HTMLVideoElement)
        elem.src = url;
    else if(elem instanceof SVGImageElement)
        elem.setAttributeNS(null, 'href', url);
    else
        elem.style.backgroundImage = 'url(' + url + ')';
};
// Intended for blob/data media. Ordinary network URLs need a fresh load event.
export default function renderImageFromUrl(elem, url, callback, useCache, processImageOnLoad) {
    if(processImageOnLoad)
        useCache = false;
    useCache !== null && useCache !== void 0 ? useCache : (useCache = processImageOnLoad === undefined);
    if(!url) {
        console.error('renderImageFromUrl: no url?', elem, url);
        callback === null || callback === void 0 ? void 0 : callback(false);
        return false;
    }
    const isVideo = elem instanceof HTMLVideoElement;
    if(isVideo || (useCache && hasLoadedURL(url))) {
        if(!isVideo && elem instanceof HTMLImageElement && isObjectURL(url)) {
            elem.addEventListener('error', () => {
                forgetLoadedURL(url);
            }, {once: true});
        }
        set(elem, url);
        if(isVideo) {
            return onMediaLoad(elem).then(() => {
                callback === null || callback === void 0 ? void 0 : callback(true);
                return true;
            }, () => {
                callback === null || callback === void 0 ? void 0 : callback(false);
                return false;
            });
        }
        callback === null || callback === void 0 ? void 0 : callback(true);
        return true;
    }
    const isImage = elem instanceof HTMLImageElement;
    const loader = isImage ? elem : new Image();
    const load = beginLoadedURLLoad(url);
    const onLoad = () => {
        if(!isImage && elem) {
            set(elem, url);
        }
        finishLoadedURLLoad(load, true);
        processImageOnLoad === null || processImageOnLoad === void 0 ? void 0 : processImageOnLoad(loader);
        callback === null || callback === void 0 ? void 0 : callback(true);
        return true;
    };
    const onError = (err) => {
        finishLoadedURLLoad(load, false);
        forgetLoadedURL(url);
        const message = err?.message || '';
        if(!message.includes('cannot be decoded')) {
            console.error('Render image from url failed:', err, url, loader, message, loader.naturalWidth);
        }
        callback === null || callback === void 0 ? void 0 : callback(false);
        return false;
    };
    loader.decoding = 'async';
    loader.src = url;
    return loader.decode().then(onLoad, onError);
}
export function renderImageFromUrlPromise(elem, url, useCache, processImageOnLoad) {
    const result = renderImageFromUrl(elem, url, undefined, useCache, processImageOnLoad);
    return result instanceof Promise ? result : Promise.resolve(result);
}
