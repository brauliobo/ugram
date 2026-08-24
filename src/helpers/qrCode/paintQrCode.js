var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import pause from '@helpers/schedulers/pause';
import textToSvgURL from '@helpers/textToSvgURL';
// The Telegram logo SVG is identical for a given tint every paint; fetch +
// recolor + data-URL it once per colour instead of on every QR regenerate.
const logoUrlCache = new Map();
function getLogoUrl(logoColor) {
    let url = logoUrlCache.get(logoColor);
    if (!url) {
        url = fetch('assets/img/logo_padded.svg')
            .then((res) => res.text())
            .then((text) => textToSvgURL(text.replace(/(fill:).+?(;)/, `$1${logoColor}$2`)));
        logoUrlCache.set(logoColor, url);
    }
    return url;
}
export function paintQrCode(options) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const { data, size, host, background, foreground, logoColor, pixelRatio = window.devicePixelRatio, QRCodeStylingCtor } = options;
        const logoUrl = yield getLogoUrl(logoColor);
        const qrCode = new QRCodeStylingCtor({
            type: 'canvas',
            width: size * pixelRatio,
            height: size * pixelRatio,
            data,
            image: logoUrl,
            dotsOptions: { color: foreground, type: 'rounded' },
            cornersSquareOptions: { type: 'extra-rounded', color: foreground },
            imageOptions: { imageSize: 0.4, margin: 0 },
            backgroundOptions: { color: background },
            qrOptions: { errorCorrectionLevel: 'L' }
        });
        qrCode.append(host);
        const canvas = host.lastChild;
        if (options.canvasClass)
            canvas.classList.add(options.canvasClass);
        // qr-code-styling races the image-load against a 1s upper bound — matches the
        // legacy behaviour so we don't leave the host stuck behind a never-loading logo.
        let drawingPromise;
        const internalDrawingPromise = qrCode._drawingPromise || qrCode._canvasDrawingPromise;
        if (internalDrawingPromise) {
            drawingPromise = internalDrawingPromise;
        }
        else {
            const image = (_a = qrCode._canvas) === null || _a === void 0 ? void 0 : _a._image;
            drawingPromise = Promise.race([
                pause(1000),
                new Promise((resolve) => {
                    if (!image || image.complete) {
                        window.requestAnimationFrame(() => resolve());
                        return;
                    }
                    image.addEventListener('load', () => {
                        window.requestAnimationFrame(() => resolve());
                    }, { once: true });
                })
            ]);
        }
        yield drawingPromise;
        return { canvas, qrCode };
    });
}
/**
 * Builds the public `t.me/<username>` link encoded in a user's QR code (the
 * "My QR code" popup). Kept beside `paintQrCode` so the QR callers share one
 * place for the link shape.
 */
export function buildTelegramUserQrUrl(username) {
    return `https://t.me/${username}`;
}
