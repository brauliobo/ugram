/** Minimal valid MP4 wrapped in Telegram's `videoStreamInfo` header for RTMP live stream tests. */

function u32be(v) {
  return [(v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff];
}

function u16be(v) {
  return [(v >>> 8) & 0xff, v & 0xff];
}

function u32le(v) {
  return [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];
}

function strBytes(s) {
  return [...Buffer.from(s, 'ascii')];
}

function box(type, ...parts) {
  const body = parts.flat();
  return [...u32be(8 + body.length), ...strBytes(type), ...body];
}

function fullBox(type, version, flags, ...parts) {
  return box(type, [version & 0xff, (flags >>> 16) & 0xff, (flags >>> 8) & 0xff, flags & 0xff], ...parts);
}

const UNITY_MATRIX = [0x00010000, 0, 0, 0, 0x00010000, 0, 0, 0, 0x40000000].flatMap(u32be);
const OPUS_SILENCE = [0xf8, 0xff, 0xfe];

function buildMinimalMp4(sample = OPUS_SILENCE) {
  const ftyp = box('ftyp', strBytes('isom'), u32be(512), strBytes('isomiso2mp41'));
  const mvhd = fullBox('mvhd', 0, 0, u32be(0), u32be(0), u32be(1000), u32be(1000), u32be(0x00010000), u16be(0x0100), new Array(10).fill(0), UNITY_MATRIX, new Array(24).fill(0), u32be(2));
  const tkhd = fullBox('tkhd', 0, 3, u32be(0), u32be(0), u32be(1), u32be(0), u32be(1000), new Array(8).fill(0), u16be(0), u16be(0), u16be(0x0100), u16be(0), UNITY_MATRIX, u32be(0), u32be(0));
  const mdhd = fullBox('mdhd', 0, 0, u32be(0), u32be(0), u32be(48000), u32be(48000), u16be(0x55c4), u16be(0));
  const hdlr = fullBox('hdlr', 0, 0, u32be(0), strBytes('soun'), new Array(12).fill(0), strBytes('SoundHandler'), [0]);
  const smhd = fullBox('smhd', 0, 0, u16be(0), u16be(0));
  const dref = fullBox('dref', 0, 0, u32be(1), fullBox('url ', 0, 1));
  const dinf = box('dinf', dref);
  const dOps = box('dOps', [0, 2], u16be(312), u32be(48000), u16be(0), [0]);
  const opus = box('Opus', new Array(6).fill(0), u16be(1), new Array(8).fill(0), u16be(2), u16be(16), u16be(0), u16be(0), u32be(48000 << 16), dOps);
  const stsd = fullBox('stsd', 0, 0, u32be(1), opus);
  const stts = fullBox('stts', 0, 0, u32be(1), u32be(1), u32be(48000));
  const stsc = fullBox('stsc', 0, 0, u32be(1), u32be(1), u32be(1), u32be(1));
  const stsz = fullBox('stsz', 0, 0, u32be(sample.length), u32be(1));

  const buildMoov = (chunkOffset) => {
    const stco = fullBox('stco', 0, 0, u32be(1), u32be(chunkOffset));
    const stbl = box('stbl', stsd, stts, stsc, stsz, stco);
    const minf = box('minf', smhd, dinf, stbl);
    const mdia = box('mdia', mdhd, hdlr, minf);
    const trak = box('trak', tkhd, mdia);
    return box('moov', mvhd, trak);
  };

  const probe = buildMoov(0);
  const moov = buildMoov(ftyp.length + probe.length + 8);
  const mdat = box('mdat', sample);
  return [...ftyp, ...moov, ...mdat];
}

const STREAM_CHUNK = (() => {
  const header = [
    ...u32le(-1590787827), // videoStreamInfo magic 0xa12e810d
    3, ...strBytes('mp4'),  // TL string 'mp4' (4 bytes aligned)
    ...u32le(1),            // activeMask
    ...u32le(0)             // eventCount
  ];
  return new Uint8Array([...header, ...buildMinimalMp4()]);
})();

export function buildRtmpStreamChunk() {
  return new Uint8Array(STREAM_CHUNK);
}
