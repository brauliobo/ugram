class AbridgedPacketCodec {
    constructor() {
        this.tag = 0xef;
        this.obfuscateTag = new Uint8Array([this.tag, this.tag, this.tag, this.tag]);
    }
    encodePacket(data) {
        const len = data.byteLength >> 2;
        let header;
        if (len < 127) {
            header = new Uint8Array([len]);
        }
        else { // Length: payload length, divided by four, and encoded as 3 length bytes (little endian)
            // header = new Uint8Array([0x7f, ...addPadding(bytesFromHex(len.toString(16)).reverse(), 3, true)/* .reverse() */]);
            header = new Uint8Array([0x7f, len & 0xFF, (len >> 8) & 0xFF, (len >> 16) & 0xFF]);
            // console.log('got nobody cause im braindead', header, len);
        }
        const out = new Uint8Array(header.byteLength + data.byteLength);
        out.set(header, 0);
        out.set(data, header.byteLength);
        return out;
    }
    readPacket(data) {
        let length = data[0];
        if (length >= 127) { // 0x7f
            length = data[1] | (data[2] << 8) | (data[3] << 16);
            return data.slice(4, 4 + (length << 2));
        }
        return data.slice(1, 1 + (length << 2));
    }
    readPackets(data) {
        const packets = [];
        let offset = 0;
        while(offset < data.byteLength) {
            let length = data[offset];
            let headerSize = 1;
            if(length >= 127) {
                if(offset + 4 > data.byteLength) break;
                length = data[offset + 1] | (data[offset + 2] << 8) | (data[offset + 3] << 16);
                headerSize = 4;
            }
            const byteLen = length << 2;
            const start = offset + headerSize;
            const end = start + byteLen;
            if(byteLen <= 0 || end > data.byteLength) {
                packets.push(data.slice(start));
                break;
            }
            packets.push(data.slice(start, end));
            offset = end;
        }
        return packets;
    }
}
export default new AbridgedPacketCodec();
