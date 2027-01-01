const encoder = new TextEncoder();

const JPEG_HEADER_HEX =
  'ffd8ffe000104a46494600010100000100010000ffdb004300281c1e231e19282321232d2b28' +
  '303c64413c37373c7b585d4964918099968f808c8aa0b4e6c3a0aadaad8a8cc8ffcbdaeef5ff' +
  'ffff9bc1fffffffaffe6fdfff8ffdb0043012b2d2d3c353c76414176f8a58ca5f8f8f8f8f8f8' +
  'f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8' +
  'f8f8f8f8f8f8ffc00011080000000003012200021101031101ffc4001f000001050101010101' +
  '0100000000000000000102030405060708090a0bffc400b51000020103030204030505040400' +
  '00017d01020300041105122131410613516107227114328191a1082342b1c11552d1f0243362' +
  '7282090a161718191a25262728292a3435363738393a434445464748494a535455565758595a' +
  '636465666768696a737475767778797a838485868788898a92939495969798999aa2a3a4a5a6' +
  'a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae1e2e3e4e5e6e7' +
  'e8e9eaf1f2f3f4f5f6f7f8f9faffc4001f010003010101010101010101000000000000010203' +
  '0405060708090a0bffc400b51100020102040403040705040400010277000102031104052131' +
  '061241510761711322328108144291a1b1c109233352f0156272d10a162434e125f11718191a' +
  '262728292a35363738393a434445464748494a535455565758595a636465666768696a737475' +
  '767778797a82838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7' +
  'b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae2e3e4e5e6e7e8e9eaf2f3f4f5f6f7f8f9' +
  'faffda000c03010002110311003f00';

const JPEG_HEADER = Uint8Array.from(JPEG_HEADER_HEX.match(/../g), (h) => parseInt(h, 16));
const ONE_PIXEL_WEBP_B64 = 'UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';

function concatBytes(parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for(const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

const u16be = (v) => new Uint8Array([(v >>> 8) & 0xff, v & 0xff]);
const u32be = (v) => new Uint8Array([(v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff]);
const u32le = (v) => new Uint8Array([v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff]);
const u64le = (v) => {
  const big = BigInt(v);
  const out = new Uint8Array(8);
  new DataView(out.buffer).setBigInt64(0, big, true);
  return out;
};

/** 16x16 MCU-aligned JPEG DC=0 EOB scan bytes (32 bits = 4 bytes per MCU). */
function jpegScanBytes(width, height) {
  const mcus = Math.max(1, Math.ceil(width / 16) * Math.ceil(height / 16));
  const scan = new Uint8Array(mcus * 4);
  for(let i = 0; i < mcus; i++) {
    scan[i * 4] = 0x28;
    scan[i * 4 + 1] = 0xa2;
    scan[i * 4 + 2] = 0x8a;
    scan[i * 4 + 3] = 0x00;
  }
  return scan;
}

/** Telegram `photoStrippedSize` payload (`0x01, h, w, ...scan`) matching `getPreviewURLFromBytes`. */
export function makeStrippedThumb(width = 16, height = 16) {
  const w = Math.max(1, Math.min(255, width));
  const h = Math.max(1, Math.min(255, height));
  return concatBytes([new Uint8Array([0x01, h, w]), jpegScanBytes(w, h)]);
}

/** Valid baseline JPEG with exact `width` x `height` and optional COM padding to reach `minBytes`. */
export function makeJpeg({width = 160, height = 120, minBytes = 0} = {}) {
  const scan = jpegScanBytes(width, height);
  const baseLen = JPEG_HEADER.length + scan.length + 2;
  let rem = Math.max(0, minBytes - baseLen);
  const comSegments = [];
  while(rem > 0) {
    const chunk = Math.min(Math.max(0, rem - 4), 65531);
    const seg = new Uint8Array(4 + chunk);
    seg[0] = 0xff;
    seg[1] = 0xfe;
    const len = 2 + chunk;
    seg[2] = (len >>> 8) & 0xff;
    seg[3] = len & 0xff;
    comSegments.push(seg);
    rem -= 4 + chunk;
  }
  const sosOff = JPEG_HEADER.length - 14;
  const headerPre = JPEG_HEADER.slice(0, sosOff);
  headerPre[163] = (height >>> 8) & 0xff;
  headerPre[164] = height & 0xff;
  headerPre[165] = (width >>> 8) & 0xff;
  headerPre[166] = width & 0xff;
  return concatBytes([
    headerPre,
    ...comSegments,
    JPEG_HEADER.slice(sosOff),
    scan,
    new Uint8Array([0xff, 0xd9])
  ]);
}

function crc32Reflected(bytes) {
  let crc = 0xffffffff;
  for(let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for(let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function adler32(bytes) {
  let a = 1;
  let b = 0;
  for(let i = 0; i < bytes.length; i++) {
    a = (a + bytes[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function pngChunk(type, data) {
  const name = encoder.encode(type);
  const body = concatBytes([name, data]);
  return concatBytes([u32be(data.length), body, u32be(crc32Reflected(body))]);
}

/** Valid RGBA PNG with exact `width` x `height`. */
export function makePng({width = 16, height = 16, rgba = [64, 140, 230, 255]} = {}) {
  const stride = 1 + width * 4;
  const raw = new Uint8Array(stride * height);
  for(let y = 0; y < height; y++) {
    const rowOff = y * stride;
    raw[rowOff] = 0;
    for(let x = 0; x < width; x++) {
      raw.set(rgba, rowOff + 1 + x * 4);
    }
  }
  const blocks = [];
  for(let off = 0; off < raw.length; off += 65535) {
    const slice = raw.subarray(off, off + 65535);
    const isFinal = off + slice.length >= raw.length ? 1 : 0;
    const len = slice.length;
    blocks.push(new Uint8Array([isFinal, len & 0xff, (len >>> 8) & 0xff, (~len) & 0xff, ((~len) >>> 8) & 0xff]));
    blocks.push(slice);
  }
  const zlib = concatBytes([new Uint8Array([0x78, 0x01]), ...blocks, u32be(adler32(raw))]);
  const ihdr = concatBytes([u32be(width), u32be(height), new Uint8Array([8, 6, 0, 0, 0])]);
  return concatBytes([
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib),
    pngChunk('IEND', new Uint8Array(0))
  ]);
}

export function makeWebp() {
  return Uint8Array.from(atob(ONE_PIXEL_WEBP_B64), (c) => c.charCodeAt(0));
}

function oggCrc(bytes) {
  let crc = 0;
  for(let i = 0; i < bytes.length; i++) {
    let r = ((crc >>> 24) ^ bytes[i]) << 24;
    for(let j = 0; j < 8; j++) {
      r = (r & 0x80000000) ? ((r << 1) ^ 0x04c11db7) : (r << 1);
    }
    crc = ((crc << 8) ^ r) >>> 0;
  }
  return crc >>> 0;
}

function oggPage(flags, granule, serial, seq, packets) {
  const segs = [];
  for(const packet of packets) {
    let rem = packet.length;
    while(rem >= 255) {
      segs.push(255);
      rem -= 255;
    }
    segs.push(rem);
  }
  const body = concatBytes(packets);
  const hdr = new Uint8Array(27 + segs.length);
  hdr.set(encoder.encode('OggS'), 0);
  hdr[4] = 0;
  hdr[5] = flags;
  hdr.set(u64le(granule), 6);
  hdr.set(u32le(serial), 14);
  hdr.set(u32le(seq), 18);
  hdr[26] = segs.length;
  hdr.set(segs, 27);
  const page = concatBytes([hdr, body]);
  page.set(u32le(oggCrc(page)), 22);
  return page;
}

/** Valid Ogg/Opus bitstream playable by Chromium and opusDecodeController. */
export function makeOggOpus({duration = 1, minBytes = 0} = {}) {
  const frameCount = Math.max(1, Math.round(duration * 50));
  const opusHead = concatBytes([
    encoder.encode('OpusHead'),
    new Uint8Array([1, 1, 0, 0, 0x80, 0xbb, 0, 0, 0, 0, 0])
  ]);
  const vendor = encoder.encode('tweb-test');
  const baseTagsLen = 8 + 4 + vendor.length + 4;
  const silentFrames = Array.from({length: frameCount}, () => new Uint8Array([0xf8, 0xff, 0xfe]));
  const pages = [
    oggPage(2, 0, 1, 0, [opusHead]),
    oggPage(0, 0, 1, 1, [concatBytes([encoder.encode('OpusTags'), u32le(vendor.length), vendor, u32le(0)])])
  ];
  const baseSize = pages[0].length + pages[1].length + 27 + frameCount + frameCount * 3;
  if(minBytes > baseSize) {
    const padSize = minBytes - baseSize - 4;
    if(padSize > 4) {
      const comment = encoder.encode('PAD=' + 'a'.repeat(Math.max(0, padSize - 4)));
      pages[1] = oggPage(0, 0, 1, 1, [concatBytes([
        encoder.encode('OpusTags'),
        u32le(vendor.length),
        vendor,
        u32le(1),
        u32le(comment.length),
        comment
      ])]);
    }
  }
  const chunk = 200;
  let seq = 2;
  let granule = 0;
  for(let i = 0; i < silentFrames.length; i += chunk) {
    const slice = silentFrames.slice(i, i + chunk);
    granule += slice.length * 960;
    const isLast = i + chunk >= silentFrames.length;
    pages.push(oggPage(isLast ? 4 : 0, granule, 1, seq++, slice));
  }
  void baseTagsLen;
  return concatBytes(pages);
}

/** Valid MPEG1 Layer 3 (128 kbps, 44100 Hz, mono) frames playable by Chromium. */
export function makeMp3({duration = 1, minBytes = 0} = {}) {
  const frameSize = 417;
  const framesForDuration = Math.max(1, Math.round(duration * 38.28));
  const framesForSize = minBytes > 0 ? Math.ceil(minBytes / frameSize) : 0;
  const totalFrames = Math.max(framesForDuration, framesForSize);
  const out = new Uint8Array(totalFrames * frameSize);
  for(let i = 0; i < totalFrames; i++) {
    const off = i * frameSize;
    out[off] = 0xff;
    out[off + 1] = 0xfb;
    out[off + 2] = 0x90;
    out[off + 3] = 0xc0;
  }
  return out;
}

class BitWriter {
  bits = [];
  bit(b) {
    this.bits.push(b ? 1 : 0);
  }
  u(n, v) {
    for(let i = n - 1; i >= 0; i--) {
      this.bit((v >>> i) & 1);
    }
  }
  ue(v) {
    const code = v + 1;
    const len = Math.floor(Math.log2(code)) + 1;
    for(let i = 0; i < len - 1; i++) {
      this.bit(0);
    }
    this.u(len, code);
  }
  se(v) {
    this.ue(v <= 0 ? -2 * v : 2 * v - 1);
  }
  rbspStop() {
    this.bit(1);
    while(this.bits.length % 8) {
      this.bit(0);
    }
    const out = new Uint8Array(this.bits.length / 8);
    for(let i = 0; i < out.length; i++) {
      let b = 0;
      for(let j = 0; j < 8; j++) {
        b = (b << 1) | this.bits[i * 8 + j];
      }
      out[i] = b;
    }
    return out;
  }
}

function makeH264Sps(mbW, mbH) {
  const w = new BitWriter();
  w.u(8, 0x67);
  w.u(8, 66);
  w.u(8, 0xc0);
  w.u(8, 10);
  w.ue(0);
  w.ue(0);
  w.ue(0);
  w.ue(0);
  w.ue(0);
  w.bit(0);
  w.ue(mbW - 1);
  w.ue(mbH - 1);
  w.bit(1);
  w.bit(0);
  w.bit(0);
  w.bit(0);
  return w.rbspStop();
}

function makeH264Pps() {
  const w = new BitWriter();
  w.u(8, 0x68);
  w.ue(0);
  w.ue(0);
  w.bit(0);
  w.bit(0);
  w.ue(0);
  w.ue(0);
  w.ue(0);
  w.bit(0);
  w.u(2, 0);
  w.se(0);
  w.se(0);
  w.se(0);
  w.bit(0);
  w.bit(0);
  w.bit(0);
  return w.rbspStop();
}

function makeH264IdrSlice(mbCount, idrPicId) {
  const w = new BitWriter();
  w.u(8, 0x65);
  w.ue(0);
  w.ue(7);
  w.ue(0);
  w.u(4, 0);
  w.ue(idrPicId);
  w.u(4, 0);
  w.bit(0);
  w.bit(0);
  w.se(0);
  for(let i = 0; i < mbCount; i++) {
    w.ue(3);
    w.ue(0);
    w.se(0);
    w.bit(1);
  }
  return w.rbspStop();
}

function mp4Box(type, parts) {
  const body = concatBytes(parts);
  return concatBytes([u32be(8 + body.length), encoder.encode(type), body]);
}

function mp4FullBox(type, version, flags, parts) {
  const vf = u32be(((version & 0xff) << 24) | (flags & 0xffffff));
  return mp4Box(type, [vf, ...parts]);
}

/** Valid H.264 Baseline MP4 playable by Chromium `<video>`, with optional `free` box padding. */
export function makeMp4({width = 64, height = 64, duration = 2, frames = 2, minBytes = 0} = {}) {
  const mbW = Math.max(1, Math.ceil(width / 16));
  const mbH = Math.max(1, Math.ceil(height / 16));
  const sps = makeH264Sps(mbW, mbH);
  const pps = makeH264Pps();
  const sampleCount = Math.max(1, frames);
  const samples = Array.from({length: sampleCount}, (_, i) => {
    const idr = makeH264IdrSlice(mbW * mbH, i);
    return concatBytes([u32be(idr.length), idr]);
  });
  const mdatBody = concatBytes(samples);
  const ts = 1000;
  const totalDur = Math.max(sampleCount, Math.round(duration * ts));
  const frameDur = Math.max(1, Math.round(totalDur / sampleCount));
  const matrix = Uint8Array.from('000100000000000000000000000000000001000000000000000000000000000040000000'.match(/../g), (h) => parseInt(h, 16));

  const avcC = mp4Box('avcC', [
    new Uint8Array([1, sps[1], sps[2], sps[3], 0xff, 0xe1]),
    u16be(sps.length),
    sps,
    new Uint8Array([1]),
    u16be(pps.length),
    pps
  ]);
  const avc1 = mp4Box('avc1', [
    new Uint8Array(6),
    u16be(1),
    new Uint8Array(16),
    u16be(width),
    u16be(height),
    u32be(0x00480000),
    u32be(0x00480000),
    new Uint8Array(4),
    u16be(1),
    new Uint8Array(32),
    u16be(0x0018),
    u16be(0xffff),
    avcC
  ]);
  const stsd = mp4FullBox('stsd', 0, 0, [u32be(1), avc1]);
  const stts = mp4FullBox('stts', 0, 0, [u32be(1), u32be(sampleCount), u32be(frameDur)]);
  const stss = mp4FullBox('stss', 0, 0, [u32be(sampleCount), ...samples.map((_, i) => u32be(i + 1))]);
  const stsc = mp4FullBox('stsc', 0, 0, [u32be(1), u32be(1), u32be(1), u32be(1)]);
  const stsz = mp4FullBox('stsz', 0, 0, [u32be(0), u32be(sampleCount), ...samples.map((s) => u32be(s.length))]);

  const buildMoov = (mdatDataOffset) => {
    const offsets = [];
    let cursor = mdatDataOffset;
    for(const s of samples) {
      offsets.push(u32be(cursor));
      cursor += s.length;
    }
    const stco = mp4FullBox('stco', 0, 0, [u32be(sampleCount), ...offsets]);
    const stbl = mp4Box('stbl', [stsd, stts, stss, stsc, stsz, stco]);
    const dref = mp4FullBox('dref', 0, 0, [u32be(1), mp4FullBox('url ', 0, 1, [])]);
    const dinf = mp4Box('dinf', [dref]);
    const vmhd = mp4FullBox('vmhd', 0, 1, [new Uint8Array(8)]);
    const minf = mp4Box('minf', [vmhd, dinf, stbl]);
    const mdhd = mp4FullBox('mdhd', 0, 0, [u32be(0), u32be(0), u32be(ts), u32be(frameDur * sampleCount), u16be(0x55c4), u16be(0)]);
    const hdlr = mp4FullBox('hdlr', 0, 0, [u32be(0), encoder.encode('vide'), new Uint8Array(12), encoder.encode('VideoHandler\0')]);
    const mdia = mp4Box('mdia', [mdhd, hdlr, minf]);
    const tkhd = mp4FullBox('tkhd', 0, 3, [
      u32be(0), u32be(0), u32be(1), u32be(0), u32be(frameDur * sampleCount),
      new Uint8Array(8), u16be(0), u16be(0), u16be(0), u16be(0), matrix,
      u32be(width << 16), u32be(height << 16)
    ]);
    const trak = mp4Box('trak', [tkhd, mdia]);
    const mvhd = mp4FullBox('mvhd', 0, 0, [
      u32be(0), u32be(0), u32be(ts), u32be(frameDur * sampleCount),
      u32be(0x00010000), u16be(0x0100), new Uint8Array(10), matrix, new Uint8Array(24), u32be(2)
    ]);
    return mp4Box('moov', [mvhd, trak]);
  };

  const ftyp = mp4Box('ftyp', [encoder.encode('isom'), u32be(0x200), encoder.encode('isomiso2avc1mp41')]);
  const baseMoov = buildMoov(0);
  const mdat = mp4Box('mdat', [mdatBody]);
  const baseTotal = ftyp.length + baseMoov.length + mdat.length;
  const freePad = minBytes > baseTotal ? Math.max(0, minBytes - baseTotal - 8) : 0;
  const freeBox = freePad > 0 || minBytes > baseTotal ? mp4Box('free', [new Uint8Array(freePad)]) : new Uint8Array(0);
  const moov = buildMoov(ftyp.length + baseMoov.length + freeBox.length + 8);
  return concatBytes([ftyp, moov, freeBox, mdat]);
}

export function makeDocumentBytes({text = 'Sample document content\n', minBytes = 0} = {}) {
  const base = encoder.encode(text);
  if(base.length >= minBytes) {
    return base;
  }
  const out = new Uint8Array(minBytes);
  out.fill(0x20);
  out.set(base, 0);
  out[minBytes - 1] = 0x0a;
  return out;
}

/** Reads width and height from JPEG, PNG, or WebP bytes when available. */
export function sniffImageDimensions(bytes) {
  if(!bytes || bytes.length < 12) {
    return undefined;
  }
  if(bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes.length >= 24) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return {w: view.getUint32(16), h: view.getUint32(20)};
  }
  if(bytes[0] === 0xff && bytes[1] === 0xd8) {
    let pos = 2;
    while(pos + 4 < bytes.length) {
      if(bytes[pos] !== 0xff) break;
      const marker = bytes[pos + 1];
      pos += 2;
      if(marker === 0xd8 || marker === 0xd9) continue;
      if(pos + 2 > bytes.length) break;
      const segLen = (bytes[pos] << 8) | bytes[pos + 1];
      if((marker === 0xc0 || marker === 0xc2) && pos + 7 <= bytes.length) {
        return {h: (bytes[pos + 3] << 8) | bytes[pos + 4], w: (bytes[pos + 5] << 8) | bytes[pos + 6]};
      }
      pos += segLen;
    }
  }
  return undefined;
}
