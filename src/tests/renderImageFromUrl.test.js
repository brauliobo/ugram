import {afterEach, describe, expect, it, vi} from 'vitest';
import renderImageFromUrl, {renderImageFromUrlPromise} from '@helpers/dom/renderImageFromUrl';
import {forgetLoadedURL, markLoadedURL} from '@helpers/dom/loadedUrlCache';

const urls = [];

afterEach(() => {
    urls.splice(0).forEach(forgetLoadedURL);
    vi.restoreAllMocks();
});

describe('renderImageFromUrl success semantics', () => {
    it('returns true synchronously for a cached image', () => {
        const url = 'blob:cached-avatar';
        const image = document.createElement('img');
        const callback = vi.fn();
        urls.push(url);
        markLoadedURL(url);

        expect(renderImageFromUrl(image, url, callback)).toBe(true);
        expect(image.src).toBe(url);
        expect(callback).toHaveBeenCalledWith(true);
    });

    it('resolves true after an image decodes', async() => {
        const image = document.createElement('img');
        image.decode = vi.fn().mockResolvedValue(undefined);

        await expect(renderImageFromUrlPromise(image, 'blob:fresh-avatar', false)).resolves.toBe(true);
    });

    it('resolves false when image decoding fails', async() => {
        const image = document.createElement('img');
        image.decode = vi.fn().mockRejectedValue(new Error('cannot be decoded'));
        const callback = vi.fn();

        await expect(renderImageFromUrl(image, 'blob:broken-avatar', callback, false)).resolves.toBe(false);
        expect(callback).toHaveBeenCalledWith(false);
    });

    it('returns false when no URL is available', async() => {
        const image = document.createElement('img');
        const callback = vi.fn();
        vi.spyOn(console, 'error').mockImplementation(() => {});

        expect(renderImageFromUrl(image, '', callback)).toBe(false);
        await expect(renderImageFromUrlPromise(image, '')).resolves.toBe(false);
        expect(callback).toHaveBeenCalledWith(false);
    });
});
