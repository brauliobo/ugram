import {describe, it, expect, beforeEach, vi} from 'vitest';
import {zipSync, strToU8} from 'fflate';
import {
  canGenerateDocumentThumbnail,
  classifyDocumentThumbnailKind,
  clearDocumentThumbnailCache,
  generateDocumentThumbnail
} from '@helpers/documentThumbnails';
import {
  extractCbzThumbnailData,
  extractEpubThumbnailData,
  extractOdfThumbnailData,
  extractOoxmlThumbnailData
} from '@helpers/documentThumbnails/zipExtractors';
import {
  extractAudioCoverArt,
  extractFlacCoverArt,
  extractId3CoverArt,
  extractMp4CoverArt
} from '@helpers/documentThumbnails/audioCoverExtractor';
import {
  getMemoryCachedThumb,
  getMemoryCacheSize,
  makeThumbCacheKey,
  setMemoryCachedThumb
} from '@helpers/documentThumbnails/cache';

// Minimal valid 1x1 PNG bytes
const SAMPLE_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41,
  0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
  0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xdd, 0x8d,
  0xb0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
  0x44, 0xae, 0x42, 0x60, 0x82
]);

// Minimal JPEG header bytes for binary extraction tests
const SAMPLE_JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]);

function encodeSyncsafe32(value) {
  return [
    (value >> 21) & 0x7f,
    (value >> 14) & 0x7f,
    (value >> 7) & 0x7f,
    value & 0x7f
  ];
}

function encodeUint32BE(value) {
  return [
    (value >>> 24) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff
  ];
}

function concatBytes(...arrays) {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for(const arr of arrays) {
    out.set(arr, offset);
    offset += arr.length;
  }
  return out;
}

function buildId3v2Apic({version = 3, mime = 'image/jpeg', imageBytes = SAMPLE_JPEG} = {}) {
  const mimeBytes = strToU8(mime);
  // encoding(0) + mime + \0 + pictureType(3=front cover) + desc(\0) + imageBytes
  const framePayload = concatBytes(
    new Uint8Array([0]),
    mimeBytes,
    new Uint8Array([0, 3, 0]),
    imageBytes
  );
  const sizeBytes = version === 4
    ? new Uint8Array(encodeSyncsafe32(framePayload.length))
    : new Uint8Array(encodeUint32BE(framePayload.length));
  const frameHeader = concatBytes(
    strToU8('APIC'),
    sizeBytes,
    new Uint8Array([0, 0])
  );
  const frame = concatBytes(frameHeader, framePayload);
  const tagHeader = concatBytes(
    strToU8('ID3'),
    new Uint8Array([version, 0, 0]),
    new Uint8Array(encodeSyncsafe32(frame.length))
  );
  return concatBytes(tagHeader, frame);
}

function makeMp4Box(type, payload) {
  return concatBytes(
    new Uint8Array(encodeUint32BE(8 + payload.length)),
    strToU8(type),
    payload
  );
}

function buildMp4WithCover(imageBytes = SAMPLE_PNG, typeIndicator = 14) {
  const ftyp = makeMp4Box('ftyp', strToU8('M4A \0\0\0\0'));
  const dataPayload = concatBytes(
    new Uint8Array(encodeUint32BE(typeIndicator)),
    new Uint8Array([0, 0, 0, 0]),
    imageBytes
  );
  const dataBox = makeMp4Box('data', dataPayload);
  const covrBox = makeMp4Box('covr', dataBox);
  const ilstBox = makeMp4Box('ilst', covrBox);
  const metaBox = makeMp4Box('meta', concatBytes(new Uint8Array([0, 0, 0, 0]), ilstBox));
  const udtaBox = makeMp4Box('udta', metaBox);
  const moovBox = makeMp4Box('moov', udtaBox);
  return concatBytes(ftyp, moovBox);
}

function buildFlacWithPicture(imageBytes = SAMPLE_PNG, mime = 'image/png') {
  const mimeBytes = strToU8(mime);
  const blockPayload = concatBytes(
    new Uint8Array(encodeUint32BE(3)), // picture type: front cover
    new Uint8Array(encodeUint32BE(mimeBytes.length)),
    mimeBytes,
    new Uint8Array(encodeUint32BE(0)), // description length
    new Uint8Array(16), // width, height, depth, colors
    new Uint8Array(encodeUint32BE(imageBytes.length)),
    imageBytes
  );
  const len = blockPayload.length;
  const header = new Uint8Array([
    0x80 | 6, // last block + type 6 (PICTURE)
    (len >> 16) & 0xff,
    (len >> 8) & 0xff,
    len & 0xff
  ]);
  return concatBytes(strToU8('fLaC'), header, blockPayload);
}

describe('documentThumbnails', () => {
  beforeEach(() => {
    clearDocumentThumbnailCache();
  });

  describe('classification and guards', () => {
    it('classifies all supported document types accurately', () => {
      expect(classifyDocumentThumbnailKind({file_name: 'book.pdf', mime_type: 'application/pdf'})).toBe('pdf');
      expect(classifyDocumentThumbnailKind({file_name: 'novel.epub', mime_type: 'application/epub+zip'})).toBe('epub');
      expect(classifyDocumentThumbnailKind({file_name: 'report.docx'})).toBe('ooxml');
      expect(classifyDocumentThumbnailKind({file_name: 'slides.pptx'})).toBe('ooxml');
      expect(classifyDocumentThumbnailKind({file_name: 'sheet.xlsx'})).toBe('ooxml');
      expect(classifyDocumentThumbnailKind({file_name: 'doc.odt'})).toBe('odf');
      expect(classifyDocumentThumbnailKind({file_name: 'deck.odp'})).toBe('odf');
      expect(classifyDocumentThumbnailKind({file_name: 'comic.cbz'})).toBe('cbz');
      expect(classifyDocumentThumbnailKind({file_name: 'raw.png', mime_type: 'image/png'})).toBe('image');
      expect(classifyDocumentThumbnailKind({file_name: 'clip.mp4', mime_type: 'video/mp4'})).toBe('video');
      expect(classifyDocumentThumbnailKind({file_name: 'song.mp3', mime_type: 'audio/mpeg'})).toBe('audio');
      expect(classifyDocumentThumbnailKind({file_name: 'notes.md', mime_type: 'text/markdown'})).toBe('text');
      expect(classifyDocumentThumbnailKind({file_name: 'archive.bin', mime_type: 'application/octet-stream'})).toBeNull();
    });

    it('rejects oversized or invalid documents', () => {
      expect(canGenerateDocumentThumbnail({id: '1', file_name: 'book.pdf', size: 1024})).toBe(true);
      expect(canGenerateDocumentThumbnail({id: '2', file_name: 'huge.pdf', size: 30 * 1024 * 1024})).toBe(false);
      expect(canGenerateDocumentThumbnail({id: '3', file_name: 'huge.txt', size: 5 * 1024 * 1024})).toBe(false);
      expect(canGenerateDocumentThumbnail({id: '4', file_name: 'unknown.xyz', size: 100})).toBe(false);
      expect(canGenerateDocumentThumbnail(null)).toBe(false);
    });
  });

  describe('EPUB extraction', () => {
    it('extracts EPUB 3 cover-image from OPF manifest', () => {
      const epub = zipSync({
        'META-INF/container.xml': strToU8(
          '<container><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>'
        ),
        'OEBPS/content.opf': strToU8(
          '<package><manifest><item id="c1" href="images/front.png" media-type="image/png" properties="cover-image"/></manifest></package>'
        ),
        'OEBPS/images/front.png': SAMPLE_PNG
      });

      const res = extractEpubThumbnailData(epub);
      expect(res).not.toBeNull();
      expect(res.mimeType).toBe('image/png');
      expect(res.imageBytes).toEqual(SAMPLE_PNG);
    });

    it('extracts EPUB 2 <meta name="cover" content="..."/> cover', () => {
      const epub = zipSync({
        'META-INF/container.xml': strToU8(
          '<container><rootfiles><rootfile full-path="content.opf"/></rootfiles></container>'
        ),
        'content.opf': strToU8(
          '<package><metadata><meta name="cover" content="cover-img"/></metadata><manifest><item id="cover-img" href="cover.jpg" media-type="image/jpeg"/></manifest></package>'
        ),
        'cover.jpg': SAMPLE_JPEG
      });

      const res = extractEpubThumbnailData(epub);
      expect(res).not.toBeNull();
      expect(res.mimeType).toBe('image/jpeg');
      expect(res.imageBytes).toEqual(SAMPLE_JPEG);
    });

    it('falls back to cover-named image when OPF has no cover metadata', () => {
      const epub = zipSync({
        'META-INF/container.xml': strToU8(
          '<container><rootfiles><rootfile full-path="book.opf"/></rootfiles></container>'
        ),
        'book.opf': strToU8('<package><manifest></manifest></package>'),
        'images/01_intro.jpg': new Uint8Array([1, 2, 3]),
        'images/book_cover.png': SAMPLE_PNG
      });

      const res = extractEpubThumbnailData(epub);
      expect(res).not.toBeNull();
      expect(res.mimeType).toBe('image/png');
      expect(res.imageBytes).toEqual(SAMPLE_PNG);
    });

    it('falls back to title and first XHTML page text when no embedded images exist', () => {
      const epub = zipSync({
        'META-INF/container.xml': strToU8(
          '<container><rootfiles><rootfile full-path="OEBPS/package.opf"/></rootfiles></container>'
        ),
        'OEBPS/package.opf': strToU8(
          '<package><metadata><dc:title>The Little Prince</dc:title></metadata>' +
          '<manifest><item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/></manifest>' +
          '<spine><itemref idref="ch1"/></spine></package>'
        ),
        'OEBPS/ch1.xhtml': strToU8(
          '<html><body><h1>Chapter 1</h1><p>Once when I was six years old.</p></body></html>'
        )
      });

      const res = extractEpubThumbnailData(epub);
      expect(res).not.toBeNull();
      expect(res.textFallback).toBeDefined();
      expect(res.textFallback.title).toBe('The Little Prince');
      expect(res.textFallback.lines).toContain('Chapter 1');
      expect(res.textFallback.lines).toContain('Once when I was six years old.');
    });
  });

  describe('OOXML, ODF, and CBZ extraction', () => {
    it('extracts ODT/ODP Thumbnails/thumbnail.png', () => {
      const odt = zipSync({
        'mimetype': strToU8('application/vnd.oasis.opendocument.text'),
        'Thumbnails/thumbnail.png': SAMPLE_PNG
      });
      const res = extractOdfThumbnailData(odt);
      expect(res).not.toBeNull();
      expect(res.mimeType).toBe('image/png');
      expect(res.imageBytes).toEqual(SAMPLE_PNG);
    });

    it('extracts DOCX/PPTX docProps/thumbnail.jpeg', () => {
      const docx = zipSync({
        '[Content_Types].xml': strToU8('<Types/>'),
        'docProps/thumbnail.jpeg': SAMPLE_JPEG
      });
      const res = extractOoxmlThumbnailData(docx);
      expect(res).not.toBeNull();
      expect(res.mimeType).toBe('image/jpeg');
      expect(res.imageBytes).toEqual(SAMPLE_JPEG);
    });

    it('falls back to word/media image in DOCX when docProps/thumbnail is absent', () => {
      const docx = zipSync({
        'word/document.xml': strToU8('<w:document/>'),
        'word/media/image1.png': SAMPLE_PNG
      });
      const res = extractOoxmlThumbnailData(docx);
      expect(res).not.toBeNull();
      expect(res.mimeType).toBe('image/png');
      expect(res.imageBytes).toEqual(SAMPLE_PNG);
    });

    it('extracts first natural-sorted image from CBZ while skipping __MACOSX', () => {
      const cbz = zipSync({
        '__MACOSX/._001.jpg': new Uint8Array([9, 9, 9]),
        'pages/page10.jpg': new Uint8Array([10, 10]),
        'pages/page2.png': SAMPLE_PNG,
        'pages/page1.jpeg': SAMPLE_JPEG
      });
      const res = extractCbzThumbnailData(cbz);
      expect(res).not.toBeNull();
      expect(res.mimeType).toBe('image/jpeg');
      expect(res.imageBytes).toEqual(SAMPLE_JPEG);
    });
  });

  describe('audio cover art extraction', () => {
    it('extracts ID3v2.3 APIC album art from MP3', () => {
      const mp3 = buildId3v2Apic({version: 3, mime: 'image/jpeg', imageBytes: SAMPLE_JPEG});
      const res = extractId3CoverArt(mp3);
      expect(res).not.toBeNull();
      expect(res.mimeType).toBe('image/jpeg');
      expect(res.imageBytes).toEqual(SAMPLE_JPEG);
    });

    it('extracts ID3v2.4 APIC album art with syncsafe frame size', () => {
      const mp3 = buildId3v2Apic({version: 4, mime: 'image/png', imageBytes: SAMPLE_PNG});
      const res = extractAudioCoverArt(mp3);
      expect(res).not.toBeNull();
      expect(res.mimeType).toBe('image/png');
      expect(res.imageBytes).toEqual(SAMPLE_PNG);
    });

    it('extracts MP4 covr atom from M4A', () => {
      const m4a = buildMp4WithCover(SAMPLE_PNG, 14);
      const res = extractMp4CoverArt(m4a);
      expect(res).not.toBeNull();
      expect(res.mimeType).toBe('image/png');
      expect(res.imageBytes).toEqual(SAMPLE_PNG);
    });

    it('extracts METADATA_BLOCK_PICTURE from FLAC', () => {
      const flac = buildFlacWithPicture(SAMPLE_PNG, 'image/png');
      const res = extractFlacCoverArt(flac);
      expect(res).not.toBeNull();
      expect(res.mimeType).toBe('image/png');
      expect(res.imageBytes).toEqual(SAMPLE_PNG);
    });
  });

  describe('deduplication and LRU cache', () => {
    it('deduplicates concurrent requests for the same document and caches the result', async() => {
      let resolveFetch;
      let markFetchEntered;
      const fetchEntered = new Promise((resolve) => {
        markFetchEntered = resolve;
      });
      const fetchPayload = vi.fn(() => {
        markFetchEntered();
        return new Promise((resolve) => {
          resolveFetch = () => resolve({blob: new Blob([SAMPLE_PNG], {type: 'image/png'})});
        });
      });
      const generateFromPayload = vi.fn(async() => 'data:image/webp;base64,AAAA');

      const doc = {id: 'doc-42', file_name: 'manual.pdf', mime_type: 'application/pdf', size: 1024};

      const p1 = generateDocumentThumbnail({doc, size: 108, _deps: {fetchPayload, generateFromPayload}});
      const p2 = generateDocumentThumbnail({doc, size: 108, _deps: {fetchPayload, generateFromPayload}});

      expect(p1).toBe(p2);

      await fetchEntered;
      resolveFetch();

      const [r1, r2] = await Promise.all([p1, p2]);
      expect(r1).toBe('data:image/webp;base64,AAAA');
      expect(r2).toBe('data:image/webp;base64,AAAA');
      expect(fetchPayload).toHaveBeenCalledTimes(1);
      expect(generateFromPayload).toHaveBeenCalledTimes(1);

      // Subsequent call hits in-memory LRU cache without invoking fetch or generate
      const r3 = await generateDocumentThumbnail({doc, size: 108, _deps: {fetchPayload, generateFromPayload}});
      expect(r3).toBe('data:image/webp;base64,AAAA');
      expect(fetchPayload).toHaveBeenCalledTimes(1);
      expect(generateFromPayload).toHaveBeenCalledTimes(1);
    });

    it('evicts the least recently used entry when exceeding max memory cache size (200)', () => {
      for(let i = 0; i < 200; i++) {
        setMemoryCachedThumb(makeThumbCacheKey(`doc-${i}`, 108), `data:image/jpeg;base64,${i}`);
      }
      expect(getMemoryCacheSize()).toBe(200);

      // Touch doc-0 so doc-1 becomes the oldest
      expect(getMemoryCachedThumb(makeThumbCacheKey('doc-0', 108))).toBe('data:image/jpeg;base64,0');

      // Insert 201st entry -> should evict doc-1, NOT doc-0
      setMemoryCachedThumb(makeThumbCacheKey('doc-200', 108), 'data:image/jpeg;base64,200');
      expect(getMemoryCacheSize()).toBe(200);
      expect(getMemoryCachedThumb(makeThumbCacheKey('doc-1', 108))).toBeUndefined();
      expect(getMemoryCachedThumb(makeThumbCacheKey('doc-0', 108))).toBe('data:image/jpeg;base64,0');
      expect(getMemoryCachedThumb(makeThumbCacheKey('doc-200', 108))).toBe('data:image/jpeg;base64,200');
    });
  });
});
