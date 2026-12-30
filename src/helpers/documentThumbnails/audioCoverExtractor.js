function readUint32BE(bytes, offset) {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>> 0
  );
}

function readSyncsafe32(bytes, offset) {
  return (
    ((bytes[offset] & 0x7f) << 21) |
    ((bytes[offset + 1] & 0x7f) << 14) |
    ((bytes[offset + 2] & 0x7f) << 7) |
    (bytes[offset + 3] & 0x7f)
  );
}

function readAscii(bytes, start, end) {
  let out = '';
  for(let i = start; i < end && i < bytes.length; i++) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

function findNullTerminator(bytes, start, end, isUtf16) {
  if(isUtf16) {
    for(let i = start; i + 1 < end; i += 2) {
      if(bytes[i] === 0 && bytes[i + 1] === 0) {
        return i + 2;
      }
    }
    return end;
  }
  for(let i = start; i < end; i++) {
    if(bytes[i] === 0) {
      return i + 1;
    }
  }
  return end;
}

function detectImageMime(bytes) {
  if(!bytes || bytes.length < 4) {
    return 'image/jpeg';
  }
  if(bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'image/png';
  }
  if(bytes[0] === 0xff && bytes[1] === 0xd8) {
    return 'image/jpeg';
  }
  if(bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) {
    return 'image/webp';
  }
  return 'image/jpeg';
}

export function extractId3CoverArt(bytes) {
  if(!bytes || bytes.length < 10) {
    return null;
  }
  if(bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) {
    return null;
  }
  const majorVersion = bytes[3];
  const flags = bytes[5];
  const tagSize = readSyncsafe32(bytes, 6);
  const tagEnd = Math.min(bytes.length, 10 + tagSize);

  let offset = 10;
  // Skip extended header if present (ID3v2.3 / v2.4)
  if((flags & 0x40) && offset + 4 <= tagEnd) {
    const extSize = majorVersion === 4
      ? readSyncsafe32(bytes, offset)
      : readUint32BE(bytes, offset) + 4;
    offset += Math.max(4, extSize);
  }

  while(offset < tagEnd) {
    if(bytes[offset] === 0) {
      break;
    }

    if(majorVersion === 2) {
      if(offset + 6 > tagEnd) {
        break;
      }
      const frameId = readAscii(bytes, offset, offset + 3);
      const frameSize = (bytes[offset + 3] << 16) | (bytes[offset + 4] << 8) | bytes[offset + 5];
      const frameStart = offset + 6;
      const frameEnd = Math.min(tagEnd, frameStart + frameSize);
      if(frameSize <= 0) {
        break;
      }
      if(frameId === 'PIC' && frameEnd > frameStart + 6) {
        const encoding = bytes[frameStart];
        const fmt = readAscii(bytes, frameStart + 1, frameStart + 4).toUpperCase();
        const isUtf16 = encoding === 1 || encoding === 2;
        const imgStart = findNullTerminator(bytes, frameStart + 5, frameEnd, isUtf16);
        if(imgStart < frameEnd) {
          const imageBytes = bytes.slice(imgStart, frameEnd);
          const mimeType = fmt === 'PNG' ? 'image/png' : detectImageMime(imageBytes);
          return {imageBytes, mimeType};
        }
      }
      offset = frameEnd;
    } else {
      if(offset + 10 > tagEnd) {
        break;
      }
      const frameId = readAscii(bytes, offset, offset + 4);
      const frameSize = majorVersion === 4
        ? readSyncsafe32(bytes, offset + 4)
        : readUint32BE(bytes, offset + 4);
      const frameStart = offset + 10;
      const frameEnd = Math.min(tagEnd, frameStart + frameSize);
      if(frameSize <= 0) {
        break;
      }
      if(frameId === 'APIC' && frameEnd > frameStart + 4) {
        const encoding = bytes[frameStart];
        const mimeEnd = findNullTerminator(bytes, frameStart + 1, frameEnd, false);
        const rawMime = readAscii(bytes, frameStart + 1, Math.max(frameStart + 1, mimeEnd - 1)).trim().toLowerCase();
        const descStart = mimeEnd + 1; // skip picture type byte
        const isUtf16 = encoding === 1 || encoding === 2;
        const imgStart = findNullTerminator(bytes, descStart, frameEnd, isUtf16);
        if(imgStart < frameEnd) {
          const imageBytes = bytes.slice(imgStart, frameEnd);
          const mimeType = rawMime.startsWith('image/') ? rawMime : detectImageMime(imageBytes);
          return {imageBytes, mimeType};
        }
      }
      offset = frameEnd;
    }
  }

  return null;
}

function findMp4Box(bytes, start, end, targetType) {
  let offset = start;
  while(offset + 8 <= end) {
    let size = readUint32BE(bytes, offset);
    const type = readAscii(bytes, offset + 4, offset + 8);
    let headerSize = 8;
    if(size === 1 && offset + 16 <= end) {
      // 64-bit extended size (use lower 32 bits for bounded files)
      size = readUint32BE(bytes, offset + 12);
      headerSize = 16;
    } else if(size === 0) {
      size = end - offset;
    }
    if(size < headerSize || offset + size > end) {
      break;
    }
    if(type === targetType) {
      return {start: offset + headerSize, end: offset + size};
    }
    offset += size;
  }
  return null;
}

export function extractMp4CoverArt(bytes) {
  if(!bytes || bytes.length < 16) {
    return null;
  }
  const ftyp = findMp4Box(bytes, 0, Math.min(bytes.length, 64), 'ftyp');
  if(!ftyp) {
    return null;
  }
  const moov = findMp4Box(bytes, 0, bytes.length, 'moov');
  if(!moov) {
    return null;
  }
  const udta = findMp4Box(bytes, moov.start, moov.end, 'udta');
  if(!udta) {
    return null;
  }
  const meta = findMp4Box(bytes, udta.start, udta.end, 'meta');
  if(!meta || meta.start + 4 >= meta.end) {
    return null;
  }
  // FullBox: skip 4 bytes of version/flags inside meta
  const ilst = findMp4Box(bytes, meta.start + 4, meta.end, 'ilst');
  if(!ilst) {
    return null;
  }
  const covr = findMp4Box(bytes, ilst.start, ilst.end, 'covr');
  if(!covr) {
    return null;
  }
  const data = findMp4Box(bytes, covr.start, covr.end, 'data');
  if(!data || data.start + 8 >= data.end) {
    return null;
  }
  const typeIndicator = readUint32BE(bytes, data.start);
  const imageBytes = bytes.slice(data.start + 8, data.end);
  if(!imageBytes.length) {
    return null;
  }
  const mimeType = typeIndicator === 14
    ? 'image/png'
    : typeIndicator === 13
      ? 'image/jpeg'
      : detectImageMime(imageBytes);
  return {imageBytes, mimeType};
}

export function extractFlacCoverArt(bytes) {
  if(!bytes || bytes.length < 8) {
    return null;
  }
  if(bytes[0] !== 0x66 || bytes[1] !== 0x4c || bytes[2] !== 0x61 || bytes[3] !== 0x43) {
    return null;
  }
  let offset = 4;
  while(offset + 4 <= bytes.length) {
    const header = bytes[offset];
    const isLast = (header & 0x80) !== 0;
    const blockType = header & 0x7f;
    const blockLength = (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3];
    const blockStart = offset + 4;
    const blockEnd = Math.min(bytes.length, blockStart + blockLength);

    if(blockType === 6 && blockEnd > blockStart + 32) {
      let p = blockStart + 4; // skip pictureType
      const mimeLen = readUint32BE(bytes, p);
      p += 4;
      const mime = readAscii(bytes, p, p + mimeLen).trim().toLowerCase();
      p += mimeLen;
      if(p + 4 > blockEnd) {
        return null;
      }
      const descLen = readUint32BE(bytes, p);
      p += 4 + descLen + 16; // skip description + width/height/depth/colors
      if(p + 4 > blockEnd) {
        return null;
      }
      const dataLen = readUint32BE(bytes, p);
      p += 4;
      if(dataLen > 0 && p + dataLen <= blockEnd) {
        const imageBytes = bytes.slice(p, p + dataLen);
        return {
          imageBytes,
          mimeType: mime.startsWith('image/') ? mime : detectImageMime(imageBytes)
        };
      }
    }

    offset = blockEnd;
    if(isLast) {
      break;
    }
  }
  return null;
}

export function extractAudioCoverArt(bytes) {
  return (
    extractId3CoverArt(bytes) ||
    extractMp4CoverArt(bytes) ||
    extractFlacCoverArt(bytes) ||
    null
  );
}
