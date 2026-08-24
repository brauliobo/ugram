var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import blobConstruct from '@helpers/blob/blobConstruct';
export default class MemoryWriter {
    constructor(mimeType, size, saveFileCallback) {
        this.mimeType = mimeType;
        this.size = size;
        this.saveFileCallback = saveFileCallback;
        this.bytes = new Uint8Array(size);
    }
    write(part, offset) {
        return __awaiter(this, void 0, void 0, function* () {
            // sometimes file size can be bigger than the prov
            const endOffset = offset + part.byteLength;
            if (endOffset > this.bytes.byteLength) {
                const newBytes = new Uint8Array(endOffset);
                newBytes.set(this.bytes, 0);
                this.bytes = newBytes;
            }
            this.bytes.set(part, offset);
        });
    }
    ;
    truncate() {
        this.bytes = new Uint8Array();
    }
    trim(size) {
        this.bytes = this.bytes.slice(0, size);
    }
    finalize(saveToStorage = true) {
        const blob = blobConstruct(this.bytes, this.mimeType);
        if (saveToStorage && this.saveFileCallback) {
            this.saveFileCallback(blob);
        }
        return blob;
    }
    getParts() {
        return this.bytes;
    }
    replaceParts(parts) {
        this.bytes = parts;
    }
}
