import {describe, expect, it} from 'vitest';
import {reactive} from 'vue';
import {sanitizePostMessageValue} from '@lib/superMessagePort';

describe('sanitizePostMessageValue', () => {
  it('unwraps nested Vue reactive proxies while preserving Uint8Array and binary fields for structuredClone', () => {
    const fileRef = new Uint8Array([1, 2, 3, 4]);
    const rawDoc = {
      _: 'document',
      id: '5215538285438311443',
      pFlags: {animated: true},
      file_reference: fileRef,
      thumbs: [{_: 'photoSize', type: 'm', bytes: new Uint8Array([9, 8])}],
      attributes: [{_: 'documentAttributeCustomEmoji', alt: '😀'}]
    };
    const proxied = reactive({media: rawDoc, queueId: 1});

    expect(() => structuredClone(proxied)).toThrow();

    const sanitized = sanitizePostMessageValue(proxied);
    expect(sanitized.media.file_reference).toBeInstanceOf(Uint8Array);
    expect(sanitized.media.thumbs[0].bytes).toBeInstanceOf(Uint8Array);

    const cloned = structuredClone(sanitized);
    expect(cloned.media.id).toBe('5215538285438311443');
    expect(ArrayBuffer.isView(cloned.media.file_reference)).toBe(true);
    expect(Array.from(cloned.media.file_reference)).toEqual([1, 2, 3, 4]);
    expect(ArrayBuffer.isView(cloned.media.thumbs[0].bytes)).toBe(true);
    expect(Array.from(cloned.media.thumbs[0].bytes)).toEqual([9, 8]);
  });
});
