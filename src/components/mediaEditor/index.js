var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __rest = (this && this.__rest) || function (s, e) {
    var t = {};
    for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
        t[p] = s[p];
    if (s != null && typeof Object.getOwnPropertySymbols === "function")
        for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
            if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
                t[p[i]] = s[p[i]];
        }
    return t;
};
import { openMediaEditor } from '@components/mediaEditor/mediaEditor';
import { snapToViewport } from '@components/mediaEditor/utils';
import SolidJSHotReloadGuardProvider from '@lib/solidjs/hotReloadGuardProvider';
export function openMediaEditorFromMedia(_a) {
    var { source, rect, animatedCanvasSize: size } = _a, rest = __rest(_a, ["source", "rect", "animatedCanvasSize"]);
    const spawnedAnimatedImage = spawnAnimatedImage({
        animatedCanvasSize: size,
        rect,
        source
    });
    openMediaEditor(Object.assign(Object.assign({}, rest), { onCanvasReady: (canvas) => __awaiter(this, void 0, void 0, function* () {
            const canvasBcr = canvas.getBoundingClientRect();
            yield spawnedAnimatedImage.animateToNewCenter(canvasBcr);
        }), onImageRendered: () => __awaiter(this, void 0, void 0, function* () {
            yield removeWithFade(spawnedAnimatedImage.imageCanvas);
        }) }), SolidJSHotReloadGuardProvider);
}
export function openMediaEditorFromMediaNoAnimation(_a) {
    var { source, animatedCanvasSize: size } = _a, rest = __rest(_a, ["source", "animatedCanvasSize"]);
    let spawnedImageCanvas;
    openMediaEditor(Object.assign(Object.assign({}, rest), { onCanvasReady: (canvas) => __awaiter(this, void 0, void 0, function* () {
            const canvasBcr = canvas.getBoundingClientRect();
            spawnedImageCanvas = spawnImageCanvas({
                rect: snapToRect(size, canvasBcr),
                source,
                animatedCanvasSize: size
            });
            yield fadeIn(spawnedImageCanvas.imageCanvas);
        }), onImageRendered: () => __awaiter(this, void 0, void 0, function* () {
            if (spawnedImageCanvas) {
                yield removeWithFade(spawnedImageCanvas.imageCanvas);
            }
        }) }), SolidJSHotReloadGuardProvider);
}
export function openMediaEditorFromMediaRaw(args) {
    openMediaEditor(Object.assign(Object.assign({}, args), { onCanvasReady: () => __awaiter(this, void 0, void 0, function* () { }), onImageRendered: () => { } }), SolidJSHotReloadGuardProvider);
}
function spawnAnimatedImage({ rect, source, animatedCanvasSize: size }) {
    const { imageCanvas, centerLeft, centerTop } = spawnImageCanvas({
        rect,
        source,
        animatedCanvasSize: size
    });
    const [sourceWidth, sourceHeight] = size;
    function animateToNewCenter(rect) {
        return __awaiter(this, void 0, void 0, function* () {
            const canvasCenterLeft = rect.left + rect.width / 2;
            const canvasCenterTop = rect.top + rect.height / 2;
            const leftDiff = canvasCenterLeft - centerLeft;
            const topDiff = canvasCenterTop - centerTop;
            const [newWidth, newHeight] = snapToViewport(sourceWidth / sourceHeight, rect.width, rect.height);
            yield imageCanvas.animate({
                transform: `translate(calc(-50% + ${leftDiff}px), calc(-50% + ${topDiff}px))`,
                width: `${newWidth}px`,
                height: `${newHeight}px`
            }, {
                duration: 200,
                fill: 'forwards',
                easing: 'ease-in-out'
            }).finished;
        });
    }
    return {
        imageCanvas,
        animateToNewCenter
    };
}
function spawnImageCanvas({ source, rect, animatedCanvasSize: size }) {
    const imageCanvas = document.createElement('canvas');
    [imageCanvas.width, imageCanvas.height] = size;
    const ctx = imageCanvas.getContext('2d');
    ctx.drawImage(source, 0, 0, imageCanvas.width, imageCanvas.height);
    imageCanvas.style.position = 'fixed';
    const centerLeft = rect.left + rect.width / 2, centerTop = rect.top + rect.height / 2, width = rect.width, height = rect.height;
    imageCanvas.style.left = centerLeft + 'px';
    imageCanvas.style.top = centerTop + 'px';
    imageCanvas.style.width = width + 'px';
    imageCanvas.style.height = height + 'px';
    imageCanvas.style.transform = 'translate(-50%, -50%)';
    imageCanvas.style.objectFit = 'cover';
    imageCanvas.style.zIndex = '1000';
    document.body.append(imageCanvas);
    return {
        centerLeft,
        centerTop,
        imageCanvas
    };
}
function fadeIn(imageCanvas) {
    return __awaiter(this, void 0, void 0, function* () {
        yield imageCanvas.animate({
            opacity: [0, 1]
        }, {
            duration: 200,
            fill: 'forwards',
            easing: 'ease-in-out'
        }).finished;
    });
}
function removeWithFade(imageCanvas) {
    return __awaiter(this, void 0, void 0, function* () {
        yield imageCanvas.animate({
            opacity: [1, 0]
        }, {
            duration: 400,
            fill: 'forwards',
            easing: 'ease-in'
        }).finished;
        imageCanvas.remove();
    });
}
function snapToRect(size, rect) {
    const [sourceWidth, sourceHeight] = size;
    const [snappedWidth, snappedHeight] = snapToViewport(sourceWidth / sourceHeight, rect.width, rect.height);
    const left = rect.left + rect.width / 2 - snappedWidth / 2;
    const top = rect.top + rect.height / 2 - snappedHeight / 2;
    return {
        left,
        top,
        width: snappedWidth,
        height: snappedHeight
    };
}
