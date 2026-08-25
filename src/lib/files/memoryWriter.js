import blobConstruct from '@helpers/blob/blobConstruct';
export default class MemoryWriter {
    constructor(mimeType, size, saveFileCallback) {
        this.mimeType = mimeType;
        this.size = size;
        this.saveFileCallback = saveFileCallback;
        this.bytes = new Uint8Array(size);
    }
    async write(part, offset) {
        // sometimes file size can be bigger than the prov
        const endOffset = offset + part.byteLength;
        if (endOffset > this.bytes.byteLength) {
            const newBytes = new Uint8Array(endOffset);
            newBytes.set(this.bytes, 0);
            this.bytes = newBytes;
        }
        this.bytes.set(part, offset);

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
