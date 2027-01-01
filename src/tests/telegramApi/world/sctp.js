/**
 * The SCTP association of the other side of a call (RFC 4960), which carries the signaling
 * messages. The mock delivers in order, so it needs no reordering or retransmission.
 */
import {randomBytes} from 'node:crypto';

const PORT = 5000;
const DATA = 0;
const INIT = 1;
const INIT_ACK = 2;
const SACK = 3;
const COOKIE_ECHO = 10;
const COOKIE_ACK = 11;
const STATE_COOKIE = 7;
const BINARY_PPID = 53;

const CRC32C = Array.from({length: 256}, (_, i) => {
  for(let bit = 0; bit < 8; ++bit) {
    i = i & 1 ? 0x82F63B78 ^ (i >>> 1) : i >>> 1;
  }
  return i >>> 0;
});

function checksum(packet) {
  const bytes = Buffer.from(packet);
  bytes.writeUInt32LE(0, 8);
  return ~bytes.reduce((crc, byte) => CRC32C[(crc ^ byte) & 0xFF] ^ (crc >>> 8), 0xFFFFFFFF) >>> 0;
}

function words(...values) {
  const bytes = Buffer.alloc(values.length * 4);
  values.forEach((value, i) => bytes.writeUInt32BE(value >>> 0, i * 4));
  return bytes;
}

/** A chunk or a parameter: a 4 byte header, the value and padding to 4 bytes. */
function record(first, second, value) {
  const bytes = Buffer.alloc((value.length + 7) & ~3);
  bytes.writeUInt8(first, 0);
  bytes.writeUInt8(second, 1);
  bytes.writeUInt16BE(value.length + 4, 2);
  value.copy(bytes, 4);
  return bytes;
}

export class Sctp {
  tag = randomBytes(4).readUInt32BE(0);
  tsn = randomBytes(4).readUInt32BE(0);
  peerTag = 0;
  sequence = 0;
  started = false;
  established = false;
  queue = [];

  constructor(transmit) {
    this.transmit = transmit;
  }

  /** What INIT and INIT ACK both carry: tag, receive window, stream counts, first TSN. */
  get hello() {
    return words(this.tag, 0x500000, 0xFFFFFFFF, this.tsn);
  }

  packet(type, flags, value) {
    const chunk = record(type, flags, value);
    const packet = Buffer.concat([words(PORT * 0x10001, this.peerTag, 0), chunk]);
    packet.writeUInt32LE(checksum(packet), 8);
    this.transmit(new Uint8Array(packet));
  }

  send(payload) {
    this.queue.push(Buffer.from(payload));
    if(this.established) {
      this.flush();
    } else if(!this.started) {
      this.started = true;
      this.packet(INIT, 0, this.hello);
    }
  }

  flush() {
    for(const payload of this.queue.splice(0)) {
      const header = words(this.tsn++, this.sequence++ & 0xFFFF, BINARY_PPID);
      this.packet(DATA, 0x03, Buffer.concat([header, payload]));
    }
  }

  establish() {
    this.established = true;
    this.flush();
  }

  /** The payloads `packet` carries. */
  receive(packet) {
    const bytes = Buffer.from(packet);
    if(bytes.readUInt32LE(8) !== checksum(bytes)) {
      throw new Error('SCTP packet with a wrong checksum');
    }

    const payloads = [];
    for(let offset = 12; offset < bytes.length; offset += (bytes.readUInt16BE(offset + 2) + 3) & ~3) {
      const type = bytes[offset];
      const value = bytes.subarray(offset + 4, offset + bytes.readUInt16BE(offset + 2));
      if(bytes.readUInt32BE(4) !== (type === INIT ? 0 : this.tag)) {
        throw new Error(`SCTP chunk ${type} with a wrong verification tag`);
      }
      if(type === INIT) {
        this.peerTag = value.readUInt32BE(0);
        this.started = true;
        this.packet(INIT_ACK, 0, Buffer.concat([this.hello, record(0, STATE_COOKIE, words(this.tag))]));
      } else if(type === INIT_ACK) {
        this.peerTag = value.readUInt32BE(0);
        this.packet(COOKIE_ECHO, 0, value.subarray(20, 16 + value.readUInt16BE(18)));
      } else if(type === COOKIE_ECHO) {
        this.packet(COOKIE_ACK, 0, Buffer.alloc(0));
        this.establish();
      } else if(type === COOKIE_ACK) {
        this.establish();
      } else if(type === DATA) {
        this.packet(SACK, 0, words(value.readUInt32BE(0), 0x500000, 0));
        payloads.push(value.subarray(12));
      }
    }
    return payloads;
  }
}
