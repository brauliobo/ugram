var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createEffect, createMemo, createSignal, on, onCleanup, onMount } from 'solid-js';
import createMiddleware from '@helpers/solid/createMiddleware';
import SwipeHandler from '@components/swipeHandler';
import { adjustmentsConfig } from '@components/mediaEditor/adjustments';
import { HistoryItem, useMediaEditorContext } from '@components/mediaEditor/context';
import { cleanupWebGl, distance } from '@components/mediaEditor/utils';
import { draw } from '@components/mediaEditor/webgl/draw';
import { initWebGL } from '@components/mediaEditor/webgl/initWebGL';
import BrushPainter from '@components/mediaEditor/canvas/brushPainter';
import useNormalizePoint from '@components/mediaEditor/canvas/useNormalizePoint';
import useProcessPoint from '@components/mediaEditor/canvas/useProcessPoint';
function drawAdjustedImage(gl, payload) {
    const { mediaState } = useMediaEditorContext();
    if (!payload)
        return;
    draw(gl, payload, Object.assign({ flip: mediaState.flip, rotation: 0, scale: 1, translation: [0, 0], imageSize: [payload.media.width, payload.media.height] }, Object.fromEntries(adjustmentsConfig.map(({ key, to100 }) => {
        const value = mediaState.adjustments[key];
        return [key, value / (to100 ? 100 : 50)];
    }))));
}
export default function BrushCanvas() {
    var _a, _b, _c, _d, _f, _g;
    const { editorState, mediaState, actions, mediaSrc, mediaType } = useMediaEditorContext();
    const [fullImageGLPayload, setFullImageGLPayload] = createSignal();
    const normalizePoint = useNormalizePoint();
    const processPoint = useProcessPoint();
    function processLine(line) {
        const transform = editorState.finalTransform;
        return Object.assign(Object.assign({}, line), { size: line.size * transform.scale, points: line.points.map(processPoint) });
    }
    const processedLines = createMemo(() => mediaState.brushDrawnLines.map(processLine));
    const [lastLine, setLastLine] = createSignal();
    const canvas = (<canvas class="media-editor__brush-canvas" classList={{
            'media-editor__brush-canvas--active': editorState.currentTab === 'brush'
        }} style={{
            'opacity': editorState.isAdjusting ? 0 : 1
        }} width={((_a = editorState.canvasSize) === null || _a === void 0 ? void 0 : _a[0]) * editorState.pixelRatio} height={((_b = editorState.canvasSize) === null || _b === void 0 ? void 0 : _b[1]) * editorState.pixelRatio}></canvas>);
    const ctx = canvas.getContext('2d');
    editorState.brushCanvas = canvas;
    const fullImageMultiplier = () => {
        var _a, _b, _c, _d;
        return Math.min(((_a = editorState.canvasSize) === null || _a === void 0 ? void 0 : _a[0]) / ((_b = editorState.mediaSize) === null || _b === void 0 ? void 0 : _b[0]), ((_c = editorState.canvasSize) === null || _c === void 0 ? void 0 : _c[1]) / ((_d = editorState.mediaSize) === null || _d === void 0 ? void 0 : _d[1])) * 2 * editorState.pixelRatio;
    };
    const fullImageCanvas = (<canvas width={(_c = editorState.mediaSize) === null || _c === void 0 ? void 0 : _c[0]} height={(_d = editorState.mediaSize) === null || _d === void 0 ? void 0 : _d[1]}/>);
    const gl = fullImageCanvas.getContext('webgl', {
        preserveDrawingBuffer: true
    });
    const fullBrushesCanvas = (<canvas width={((_f = editorState.mediaSize) === null || _f === void 0 ? void 0 : _f[0]) * fullImageMultiplier()} height={((_g = editorState.mediaSize) === null || _g === void 0 ? void 0 : _g[1]) * fullImageMultiplier()}/>);
    let brushPainter = new BrushPainter({
        imageCanvas: editorState.imageCanvas,
        targetCanvas: canvas
    });
    let fullBrushPainter;
    onMount(() => __awaiter(this, void 0, void 0, function* () {
        if (mediaType !== 'image')
            return;
        const middleware = createMiddleware().get();
        setFullImageGLPayload(yield initWebGL({ gl, mediaSrc, mediaType, videoTime: 0, middleware }));
    }));
    onCleanup(() => {
        cleanupWebGl(gl);
    });
    createEffect(() => {
        const payload = fullImageGLPayload();
        drawAdjustedImage(gl, payload);
    });
    createEffect(on(fullImageGLPayload, () => {
        const payload = fullImageGLPayload();
        if (payload)
            setTimeout(() => redrawFull(), 100);
    }));
    createEffect(on(() => editorState.canvasSize, () => {
        brushPainter = new BrushPainter({
            imageCanvas: editorState.imageCanvas,
            targetCanvas: canvas
        });
        redraw();
    }));
    function resetLastLine() {
        setLastLine({
            color: editorState.currentBrush.color,
            brush: editorState.currentBrush.brush,
            size: (editorState.currentBrush.size * editorState.pixelRatio) / editorState.finalTransform.scale,
            points: []
        });
    }
    createEffect(() => {
        resetLastLine();
    });
    createEffect(() => {
        if (editorState.isMoving) {
            const transform = editorState.finalTransform;
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.save();
            ctx.translate(transform.translation[0] + canvas.width / 2, transform.translation[1] + canvas.height / 2);
            ctx.rotate(transform.rotation);
            ctx.scale(transform.scale, transform.scale);
            const [w, h] = editorState.mediaSize;
            ctx.drawImage(fullBrushesCanvas, -(w / 2), -(h / 2), w, h);
            ctx.restore();
        }
        else {
            redraw();
            redrawFull();
        }
    });
    function redraw() {
        brushPainter.clear();
        brushPainter.saveLastLine();
        processedLines().forEach((line) => brushPainter.drawLine(line));
    }
    function processLineForFullImage(line) {
        return Object.assign(Object.assign({}, line), { size: line.size * fullImageMultiplier(), points: line.points.map((point) => {
                var _a, _b;
                return [
                    (point[0] + ((_a = editorState.mediaSize) === null || _a === void 0 ? void 0 : _a[0]) / 2) * fullImageMultiplier(),
                    (point[1] + ((_b = editorState.mediaSize) === null || _b === void 0 ? void 0 : _b[1]) / 2) * fullImageMultiplier()
                ];
            }) });
    }
    function redrawFull() {
        if (!fullBrushPainter)
            return;
        fullBrushPainter.clear();
        fullBrushPainter.saveLastLine();
        mediaState.brushDrawnLines.forEach((line) => fullBrushPainter.drawLine(processLineForFullImage(line)));
    }
    createEffect(on(() => editorState.mediaSize, () => {
        var _a;
        if (!((_a = editorState.mediaSize) === null || _a === void 0 ? void 0 : _a[0]))
            return;
        fullBrushPainter = new BrushPainter({
            imageCanvas: fullImageCanvas,
            targetCanvas: fullBrushesCanvas,
            blurAmount: BrushPainter.defaultBlurAmount * fullImageMultiplier()
        });
        redraw();
        redrawFull();
    }));
    createEffect(() => {
        if (editorState.isAdjusting) {
            onCleanup(() => {
                redraw();
                redrawFull();
            });
        }
    });
    actions.redrawBrushes = () => {
        redraw();
        redrawFull();
    };
    onCleanup(() => {
        actions.redrawBrushes = () => { };
    });
    onMount(() => {
        let initialPosition;
        let points = [];
        let builtUpDistance = 0;
        function saveLastLine() {
            mediaState.brushDrawnLines.push(lastLine());
            actions.pushToHistory({
                path: ['brushDrawnLines', mediaState.brushDrawnLines.length - 1],
                newValue: lastLine(),
                oldValue: HistoryItem.RemoveArrayItem
            });
            fullBrushPainter.updateBlurredImage();
            fullBrushPainter.drawLine(processLineForFullImage(lastLine()));
            resetLastLine();
            brushPainter.saveLastLine();
            points = [];
            initialPosition = undefined;
        }
        function startSwipe(x, y) {
            const bcr = canvas.getBoundingClientRect();
            initialPosition = [x - bcr.left, y - bcr.top];
            const point = normalizePoint(initialPosition);
            points = [point];
            setLastLine((prev) => (Object.assign(Object.assign({}, prev), { points })));
            brushPainter.updateBlurredImage();
            brushPainter.previewLine(processLine(lastLine()));
            editorState.selectedResizableLayer = undefined;
        }
        function endSwipe() {
            if (points.length === 1) {
                saveLastLine();
            }
        }
        canvas.addEventListener('mousedown', (e) => {
            startSwipe(e.clientX, e.clientY);
        });
        canvas.addEventListener('touchstart', (e) => {
            startSwipe(e.touches[0].clientX, e.touches[0].clientY);
        });
        canvas.addEventListener('mouseup', () => {
            endSwipe();
        });
        canvas.addEventListener('touchend', () => {
            endSwipe();
        });
        const swipeHandler = new SwipeHandler({
            element: canvas,
            cursor: '',
            onSwipe: (xDiff, yDiff, _e) => {
                const point = normalizePoint([initialPosition[0] + xDiff, initialPosition[1] + yDiff]);
                if (points.length > 0) {
                    const lastPoint = points[points.length - 1];
                    builtUpDistance += distance(processPoint(lastPoint), processPoint(point));
                }
                if (builtUpDistance < Math.min(lastLine().size, 12) * editorState.pixelRatio && points.length > 1) {
                    points[points.length - 1] = point;
                }
                else {
                    points.push(point);
                    builtUpDistance = 0;
                }
                setLastLine((prev) => (Object.assign(Object.assign({}, prev), { points })));
                brushPainter.previewLine(processLine(lastLine()));
            },
            onReset() {
                (() => __awaiter(this, void 0, void 0, function* () {
                    builtUpDistance = 0;
                    if (lastLine().brush === 'arrow') {
                        yield brushPainter.animateArrowBrush(processLine(lastLine()));
                    }
                    saveLastLine();
                }))();
            }
        });
        onCleanup(() => {
            swipeHandler.removeListeners();
        });
    });
    return <>{canvas}</>;
}
