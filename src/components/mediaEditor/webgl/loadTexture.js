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
import createVideoForDrawing from '@components/mediaEditor/canvas/createVideoForDrawing';
export function loadTexture(_a) {
    return __awaiter(this, arguments, void 0, function* ({ gl, mediaSrc, mediaType, videoTime, waitToSeek, middleware }) {
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        let media;
        if (mediaType === 'image') {
            const image = new Image();
            image.src = mediaSrc;
            const deferred = deferredPromise();
            image.addEventListener('load', () => void deferred.resolve());
            yield deferred;
            media = {
                image,
                width: image.naturalWidth,
                height: image.naturalHeight
            };
        }
        else {
            const video = yield createVideoForDrawing(mediaSrc, { currentTime: videoTime, waitToSeek, middleware });
            media = {
                video,
                width: video.videoWidth,
                height: video.videoHeight
            };
        }
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, media.video || media.image);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        return { media, texture };
    });
}
