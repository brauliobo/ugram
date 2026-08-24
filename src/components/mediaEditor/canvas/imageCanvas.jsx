var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { adjustmentsConfig } from '@components/mediaEditor/adjustments';
import initVideoPlayback from '@components/mediaEditor/canvas/initVideoPlayback';
import { useMediaEditorContext } from '@components/mediaEditor/context';
import { cleanupWebGl, snapToAvailableQuality, snapToViewport } from '@components/mediaEditor/utils';
import { draw } from '@components/mediaEditor/webgl/draw';
import { initWebGL } from '@components/mediaEditor/webgl/initWebGL';
import createMiddleware from '@helpers/solid/createMiddleware';
import { withCurrentOwner } from '@helpers/solid/withCurrentOwner';
import { batch, createEffect, createReaction, onCleanup, onMount } from 'solid-js';
import { useCropOffset } from './useCropOffset';
function drawAdjustedImage(gl) {
    const { editorState, mediaState } = useMediaEditorContext();
    const payload = editorState.renderingPayload;
    if (!payload)
        return;
    draw(gl, payload, Object.assign(Object.assign(Object.assign({}, editorState.finalTransform), { imageSize: [payload.media.width, payload.media.height] }), Object.fromEntries(adjustmentsConfig.map(({ key, to100 }) => {
        const value = mediaState.adjustments[key];
        return [key, value / (to100 ? 100 : 50)];
    }))));
}
export default function ImageCanvas() {
    const { editorState, mediaState, mediaSrc, mediaType, actions, isEditingForAvatar } = useMediaEditorContext();
    const cropOffset = useCropOffset();
    const canvas = (<canvas width={editorState.canvasSize[0] * editorState.pixelRatio} height={editorState.canvasSize[1] * editorState.pixelRatio}/>);
    const gl = canvas.getContext('webgl', {
        preserveDrawingBuffer: true
    });
    editorState.imageCanvas = canvas;
    const ownedDrawAdjustedImage = withCurrentOwner(() => drawAdjustedImage(gl));
    const ownedInitVideoPlayback = withCurrentOwner(() => initVideoPlayback({ gl, drawAdjustedImage: ownedDrawAdjustedImage }));
    const middleware = createMiddleware().get();
    function init() {
        return __awaiter(this, void 0, void 0, function* () {
            const payload = yield initWebGL({ gl, mediaSrc, mediaType, videoTime: mediaState.currentVideoTime, middleware });
            batch(() => {
                editorState.renderingPayload = payload;
                editorState.mediaSize = [payload.media.width, payload.media.height];
                editorState.mediaRatio = payload.media.width / payload.media.height;
                if (!mediaState.videoQuality) {
                    const videoQuality = snapToAvailableQuality(payload.media.height);
                    actions.updateMediaStateClone(state => {
                        state.videoQuality = videoQuality;
                    });
                    mediaState.videoQuality = videoQuality;
                }
                if (isEditingForAvatar && !mediaState.currentImageRatio) {
                    const squareRatio = 1;
                    const [w1, h1] = snapToViewport(editorState.mediaRatio, cropOffset().width, cropOffset().height);
                    const [w2, h2] = snapToViewport(squareRatio, cropOffset().width, cropOffset().height);
                    mediaState.scale = Math.max(w2 / w1, h2 / h1);
                    mediaState.currentImageRatio = squareRatio;
                    editorState.fixedImageRatioKey = '1x1';
                    actions.updateMediaStateClone(state => {
                        state.currentImageRatio = squareRatio;
                        state.scale = mediaState.scale;
                    });
                }
                else if (!mediaState.currentImageRatio) {
                    const ratio = payload.media.width / payload.media.height;
                    actions.updateMediaStateClone(state => {
                        state.currentImageRatio = ratio;
                    });
                    mediaState.currentImageRatio = ratio;
                }
            });
            ownedInitVideoPlayback();
        });
    }
    onMount(() => {
        if (editorState.isReady)
            init(); // When hot reloading
        else {
            const track = createReaction(() => {
                init();
            });
            track(() => editorState.isReady);
        }
    });
    createEffect(() => {
        drawAdjustedImage(gl);
    });
    onCleanup(() => {
        cleanupWebGl(gl);
    });
    return <>{canvas}</>;
}
