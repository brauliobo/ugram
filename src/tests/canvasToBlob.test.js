var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import canvasToBlob from '@helpers/canvas/canvasToBlob';
describe('canvasToBlob', () => {
    it('resolves the encoded blob', () => __awaiter(void 0, void 0, void 0, function* () {
        const blob = new Blob(['image'], { type: 'image/png' });
        const canvas = {
            toBlob: (callback) => callback(blob)
        };
        yield expect(canvasToBlob(canvas, 'image/png')).resolves.toBe(blob);
    }));
    it('rejects when canvas encoding fails', () => __awaiter(void 0, void 0, void 0, function* () {
        const canvas = {
            toBlob: (callback) => callback(null)
        };
        yield expect(canvasToBlob(canvas, 'image/png')).rejects.toThrow('Failed to encode canvas');
    }));
});
