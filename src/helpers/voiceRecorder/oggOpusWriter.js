// OGG container muxer for Opus packets, per RFC 7845 (Opus-in-Ogg) and RFC 3533 (Ogg).
// Used to wrap raw Opus packets emitted by WebCodecs AudioEncoder into the
// `audio/ogg;codecs=opus` container that Telegram expects for voice messages.
const OGG_CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; ++i) {
        let r = i << 24;
        for (let j = 0; j < 8; ++j) {
            r = (r & 0x80000000) ? (((r << 1) >>> 0) ^ 0x04C11DB7) : ((r << 1) >>> 0);
        }
        table[i] = r >>> 0;
    }
    return table;
})();
function oggCrc(bytes) {
    let crc = 0;
    for (let i = 0; i < bytes.length; ++i) {
        crc = (((crc << 8) >>> 0) ^ OGG_CRC_TABLE[((crc >>> 24) ^ bytes[i]) & 0xFF]) >>> 0;
    }
    return crc >>> 0;
}
// Default OpusHead used when the encoder did not provide a description.
// Pre-skip 312 samples is the libopus default for a fresh encoder at 48kHz.
function buildOpusHead(channels, inputSampleRate, preSkip) {
    const head = new Uint8Array(19);
    const view = new DataView(head.buffer);
    head.set([0x4F, 0x70, 0x75, 0x73, 0x48, 0x65, 0x61, 0x64], 0); // 'OpusHead'
    head[8] = 1;
    head[9] = channels;
    view.setUint16(10, preSkip, true);
    view.setUint32(12, inputSampleRate, true);
    view.setInt16(16, 0, true);
    head[18] = 0;
    return head;
}
function buildOpusTags(vendor) {
    const enc = new TextEncoder();
    const v = enc.encode(vendor);
    const tags = new Uint8Array(8 + 4 + v.length + 4);
    const view = new DataView(tags.buffer);
    tags.set([0x4F, 0x70, 0x75, 0x73, 0x54, 0x61, 0x67, 0x73], 0); // 'OpusTags'
    view.setUint32(8, v.length, true);
    tags.set(v, 12);
    view.setUint32(12 + v.length, 0, true); // 0 user comments
    return tags;
}
const OGG_HEADER_TYPE_CONTINUED = 0x01;
const OGG_HEADER_TYPE_BOS = 0x02;
const OGG_HEADER_TYPE_EOS = 0x04;
const MAX_PAGE_SEGMENTS = 255;
const MAX_SEGMENT_LEN = 255;
export default class OggOpusWriter {
    constructor(options) {
        var _a, _b, _c, _d;
        this.pageSequence = 0;
        this.granulePosition = 0;
        this.pageBuffer = [];
        this.samplesInCurrentPage = 0;
        this.chunks = [];
        this.headersWritten = false;
        this.finalized = false;
        this.channels = options.channels;
        this.inputSampleRate = options.inputSampleRate;
        this.vendor = (_a = options.vendor) !== null && _a !== void 0 ? _a : 'tweb';
        this.preSkip = (_b = options.preSkip) !== null && _b !== void 0 ? _b : 312;
        this.serial = (_c = options.serialNumber) !== null && _c !== void 0 ? _c : ((Math.random() * 0xFFFFFFFF) >>> 0);
        this.pageGranularitySamples = (_d = options.pageGranularitySamples) !== null && _d !== void 0 ? _d : 48000;
    }
    // Optional: replace the default OpusHead with the one the encoder provided
    // (via EncodedAudioChunkMetadata.decoderConfig.description). Must be called
    // before any writePacket().
    setOpusHead(opusHead) {
        if (this.headersWritten)
            return;
        this.writeHeaderPagesWith(opusHead);
    }
    ensureHeadersWritten() {
        if (this.headersWritten)
            return;
        this.writeHeaderPagesWith(buildOpusHead(this.channels, this.inputSampleRate, this.preSkip));
    }
    writeHeaderPagesWith(opusHead) {
        this.emitPage([opusHead], 0, OGG_HEADER_TYPE_BOS);
        this.emitPage([buildOpusTags(this.vendor)], 0, 0);
        this.headersWritten = true;
    }
    writePacket(packet, durationSamples) {
        if (this.finalized)
            return;
        this.ensureHeadersWritten();
        this.pageBuffer.push(packet);
        this.samplesInCurrentPage += durationSamples;
        this.granulePosition += durationSamples;
        if (this.shouldFlushPage()) {
            this.flushDataPage(false);
        }
    }
    shouldFlushPage() {
        if (this.pageBuffer.length >= MAX_PAGE_SEGMENTS)
            return true;
        if (this.samplesInCurrentPage >= this.pageGranularitySamples)
            return true;
        let segmentCount = 0;
        for (let i = 0; i < this.pageBuffer.length; ++i) {
            segmentCount += Math.floor(this.pageBuffer[i].length / MAX_SEGMENT_LEN) + 1;
            if (segmentCount >= MAX_PAGE_SEGMENTS)
                return true;
        }
        return false;
    }
    flushDataPage(eos) {
        if (!this.pageBuffer.length) {
            if (eos)
                this.emitPage([], this.granulePosition, OGG_HEADER_TYPE_EOS);
            return;
        }
        this.emitPage(this.pageBuffer, this.granulePosition, eos ? OGG_HEADER_TYPE_EOS : 0);
        this.pageBuffer = [];
        this.samplesInCurrentPage = 0;
    }
    emitPage(packets, granulePos, headerType) {
        const page = this.buildPage(packets, granulePos, headerType, this.pageSequence++);
        this.chunks.push(page);
    }
    buildPage(packets, granulePos, headerType, pageSequence) {
        const segments = [];
        let payloadLen = 0;
        for (let i = 0; i < packets.length; ++i) {
            const len = packets[i].length;
            const full = Math.floor(len / MAX_SEGMENT_LEN);
            for (let j = 0; j < full; ++j)
                segments.push(MAX_SEGMENT_LEN);
            segments.push(len % MAX_SEGMENT_LEN);
            payloadLen += len;
        }
        const segCount = segments.length;
        const page = new Uint8Array(27 + segCount + payloadLen);
        const view = new DataView(page.buffer);
        page.set([0x4F, 0x67, 0x67, 0x53], 0); // 'OggS'
        page[4] = 0;
        page[5] = headerType;
        view.setUint32(6, (granulePos >>> 0), true);
        view.setUint32(10, (Math.floor(granulePos / 0x100000000) >>> 0), true);
        view.setUint32(14, this.serial, true);
        view.setUint32(18, pageSequence, true);
        view.setUint32(22, 0, true);
        page[26] = segCount;
        for (let i = 0; i < segCount; ++i)
            page[27 + i] = segments[i];
        let off = 27 + segCount;
        for (let i = 0; i < packets.length; ++i) {
            page.set(packets[i], off);
            off += packets[i].length;
        }
        view.setUint32(22, oggCrc(page), true);
        return page;
    }
    finalize() {
        if (this.finalized)
            return this.concat();
        this.ensureHeadersWritten();
        this.flushDataPage(true);
        this.finalized = true;
        return this.concat();
    }
    // Build a playable OGG snapshot of everything written so far without mutating
    // internal state. The snapshot always closes with an EOS page (carrying any
    // pending packets) so decoders read the correct duration; the live writer
    // keeps its state and continues from where it left off on the next packet.
    snapshot() {
        if (!this.headersWritten)
            return new Uint8Array(0);
        const extraPage = this.buildPage(this.pageBuffer, this.granulePosition, OGG_HEADER_TYPE_EOS, this.pageSequence);
        let total = extraPage.length;
        for (let i = 0; i < this.chunks.length; ++i)
            total += this.chunks[i].length;
        const out = new Uint8Array(total);
        let off = 0;
        for (let i = 0; i < this.chunks.length; ++i) {
            out.set(this.chunks[i], off);
            off += this.chunks[i].length;
        }
        out.set(extraPage, off);
        return out;
    }
    concat() {
        let total = 0;
        for (let i = 0; i < this.chunks.length; ++i)
            total += this.chunks[i].length;
        const out = new Uint8Array(total);
        let off = 0;
        for (let i = 0; i < this.chunks.length; ++i) {
            out.set(this.chunks[i], off);
            off += this.chunks[i].length;
        }
        return out;
    }
}
