var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createEffect, onCleanup } from 'solid-js';
import deferredPromise from '@helpers/cancellablePromise';
import createMiddleware from '@helpers/solid/createMiddleware';
import { useMediaEditorContext } from '@components/mediaEditor/context';
import { snapToViewport } from '@components/mediaEditor/utils';
import createVideoForDrawing from '@components/mediaEditor/canvas/createVideoForDrawing';
import styles from '@components/mediaEditor/canvas/videoControls.module.scss';
export default function useVideoControlsCanvas({ getCanvas, size }) {
    const { editorState, mediaSrc } = useMediaEditorContext();
    createEffect(() => {
        var _a;
        const media = (_a = editorState.renderingPayload) === null || _a === void 0 ? void 0 : _a.media;
        const canvas = getCanvas();
        if (!media || !canvas || !size.width || !size.height)
            return;
        const ratio = media.width / media.height;
        const ctx = canvas.getContext('2d');
        let deferred = deferredPromise(), cleaned = false;
        onCleanup(() => {
            cleaned = true;
            deferred === null || deferred === void 0 ? void 0 : deferred.resolve();
            ctx.clearRect(0, 0, canvas.width, canvas.height);
        });
        const middleware = createMiddleware().get();
        (() => __awaiter(this, void 0, void 0, function* () {
            const video = yield createVideoForDrawing(mediaSrc, { currentTime: 0, middleware });
            // (window as any).myWeakRef = new WeakRef(video); // works
            if (cleaned)
                return;
            video.addEventListener('seeked', () => {
                deferred === null || deferred === void 0 ? void 0 : deferred.resolve();
            });
            const [chunkWidth, chunkHeight] = snapToViewport(ratio, size.width, size.height);
            for (let x = 0; x < size.width; x += chunkWidth) {
                deferred = deferredPromise();
                video.currentTime = x / size.width * video.duration;
                yield deferred;
                if (cleaned)
                    return;
                ctx.drawImage(video, x, 0, chunkWidth, chunkHeight);
                const fade = document.createElement('div');
                fade.classList.add(styles.FrameFade);
                fade.style.top = '0px';
                fade.style.left = x + 'px';
                fade.style.width = chunkWidth + 0.5 + 'px'; // add a few px to prevent unexpected borders
                fade.style.height = chunkHeight + 'px';
                canvas.after(fade);
                fade.animate({ opacity: [1, 0] }, { duration: 500, easing: 'ease-in-out' }).finished
                    .then(() => fade.remove());
            }
        }))();
    });
}
