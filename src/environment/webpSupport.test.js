import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function loadSupport(dataUrl) {
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(dataUrl);
  const {default: isWebpSupported} = await import('./webpSupport');
  return isWebpSupported;
}

describe('WebP feature detection', () => {
  it('reports support for a WebP data URL', async() => {
    await expect(loadSupport('data:image/webp;base64,')).resolves.toBe(true);
  });

  it('reports no support for a different data URL', async() => {
    await expect(loadSupport('data:image/png;base64,')).resolves.toBe(false);
  });

  it.each([null, undefined, 0])('reports no support for a non-string result: %s', async(dataUrl) => {
    await expect(loadSupport(dataUrl)).resolves.toBe(false);
  });
});
