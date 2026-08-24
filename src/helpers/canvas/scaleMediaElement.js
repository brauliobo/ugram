var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import IS_IMAGE_BITMAP_SUPPORTED from '@environment/imageBitmapSupport';
import canvasToBlob from '@helpers/canvas/canvasToBlob';
export default function scaleMediaElement(options) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b, _c;
        const canvas = document.createElement('canvas');
        const size = (_a = options.size) !== null && _a !== void 0 ? _a : options.mediaSize.aspectFitted(options.boxSize);
        const dpr = window.devicePixelRatio && 1;
        canvas.width = size.width * dpr;
        canvas.height = size.height * dpr;
        const ctx = canvas.getContext('2d');
        let source;
        if (IS_IMAGE_BITMAP_SUPPORTED) {
            source = yield createImageBitmap(options.media, { resizeWidth: size.width, resizeHeight: size.height });
        }
        else {
            source = options.media;
        }
        ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
        if (IS_IMAGE_BITMAP_SUPPORTED) {
            source === null || source === void 0 ? void 0 : source.close();
        }
        const mimeType = (_b = options.mimeType) !== null && _b !== void 0 ? _b : 'image/jpeg';
        const quality = (_c = options.quality) !== null && _c !== void 0 ? _c : 1;
        if (options.toDataURL) {
            const url = canvas.toDataURL(mimeType, quality);
            return { url, size };
        }
        const blob = yield canvasToBlob(canvas, mimeType, quality);
        return { blob, size };
    });
}
