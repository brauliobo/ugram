import {beforeEach, describe, expect, it} from 'vitest';
import {
  getConvertedStickerThumbBytes,
  isStickerThumbConverted,
  markStickerThumbConverted,
  resetConvertedStickerThumbState,
  resolveStickerThumbForPreview
} from '@components/wrappers/stickerThumbState';

describe('stickerThumbState (UI-owned converted thumb state)', () => {
  beforeEach(() => {
    resetConvertedStickerThumbState();
  });

  it('tracks converted sticker thumb bytes without mutating frozen doc or thumb entities', () => {
    const rawBytes = new Uint8Array([1, 2, 3]);
    const convertedBytes = new Uint8Array([4, 5, 6, 7]);
    const thumb = Object.freeze({_: 'photoStrippedSize', type: 'i', bytes: rawBytes});
    const doc = Object.freeze({
      _: 'document',
      id: 'sticker-1',
      pFlags: Object.freeze({}),
      thumbs: Object.freeze([thumb])
    });

    expect(isStickerThumbConverted(doc)).toBe(false);
    expect(getConvertedStickerThumbBytes(doc.id)).toBeUndefined();
    expect(resolveStickerThumbForPreview(doc, thumb)).toBe(thumb);

    markStickerThumbConverted(doc.id, convertedBytes);

    expect(isStickerThumbConverted(doc)).toBe(true);
    expect(getConvertedStickerThumbBytes(doc.id)).toBe(convertedBytes);
    expect(doc.pFlags).toEqual({});
    expect(thumb.bytes).toBe(rawBytes);

    const resolved = resolveStickerThumbForPreview(doc, thumb);
    expect(resolved).not.toBe(thumb);
    expect(resolved.bytes).toBe(convertedBytes);
    expect(resolved.type).toBe('i');
  });

  it('honours backend-reported stickerThumbConverted flag even before UI conversion', () => {
    const doc = Object.freeze({
      _: 'document',
      id: 'sticker-2',
      pFlags: Object.freeze({stickerThumbConverted: true})
    });

    expect(isStickerThumbConverted(doc)).toBe(true);
  });

  it('returns false for null or undefined docs and clears state on reset', () => {
    expect(isStickerThumbConverted(null)).toBe(false);
    expect(isStickerThumbConverted(undefined)).toBe(false);

    markStickerThumbConverted('sticker-3', new Uint8Array([9]));
    expect(isStickerThumbConverted({_: 'document', id: 'sticker-3', pFlags: {}})).toBe(true);

    resetConvertedStickerThumbState();
    expect(isStickerThumbConverted({_: 'document', id: 'sticker-3', pFlags: {}})).toBe(false);
  });
});
