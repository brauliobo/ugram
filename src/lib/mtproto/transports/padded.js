import { nextRandomUint, randomBytes } from '@helpers/random';
import { IntermediatePacketCodec } from '@lib/mtproto/transports/intermediate';
/*  Data packets are aligned to 4bytes. This codec adds random bytes of size
  from 0 to 3 bytes, which are ignored by decoder. */
class PaddedIntermediatePacketCodec extends IntermediatePacketCodec {
    constructor() {
        super(...arguments);
        this.tag = 0xdd;
        this.obfuscateTag = new Uint8Array([this.tag, this.tag, this.tag, this.tag]);
    }
    encodePacket(data) {
        const padding = randomBytes(nextRandomUint(8) % 3);
        const len = data.byteLength + padding.byteLength;
        const header = new Uint8Array(new Uint32Array([len]).buffer);
        console.log('encodePacket', padding, len, data, header);
        return header.concat(data, padding);
    }
    readPacket(data) {
        const padLength = data.byteLength % 4;
        if (padLength > 0) {
            return data.slice(4, -padLength);
        }
        return data.slice(4);
    }
}
export default new PaddedIntermediatePacketCodec();
