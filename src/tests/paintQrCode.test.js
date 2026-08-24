var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { paintQrCode } from '@helpers/qrCode/paintQrCode';
describe('paintQrCode', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });
    it('waits for the current qr-code-styling canvas promise', () => __awaiter(void 0, void 0, void 0, function* () {
        vi.stubGlobal('fetch', vi.fn(() => __awaiter(void 0, void 0, void 0, function* () {
            return ({
                text: () => __awaiter(void 0, void 0, void 0, function* () { return '<svg style="fill:#000;"></svg>'; })
            });
        })));
        class QRCodeStylingStub {
            constructor() {
                this._canvasDrawingPromise = Promise.resolve();
            }
            append(host) {
                host.append(document.createElement('canvas'));
            }
        }
        const host = document.createElement('div');
        const result = yield paintQrCode({
            data: 'test',
            size: 128,
            host,
            background: '#fff',
            foreground: '#000',
            logoColor: '#123456',
            QRCodeStylingCtor: QRCodeStylingStub
        });
        expect(result.canvas).toBeInstanceOf(HTMLCanvasElement);
        expect(result.canvas.parentElement).toBe(host);
    }));
});
