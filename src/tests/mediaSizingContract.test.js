import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import mediaSizes, { getAudioWaveformWidth, MEDIA_SIZE_LIMITS } from '@helpers/mediaSizes';
import setAttachmentSize from '@helpers/setAttachmentSize';
import { makeMediaSize } from '@helpers/mediaSize';

const chatBubbleSource = readFileSync(resolve(process.cwd(), 'src/scss/partials/_chatBubble.scss'), 'utf8');
const audioSource = readFileSync(resolve(process.cwd(), 'src/scss/partials/_audio.scss'), 'utf8');
const documentSource = readFileSync(resolve(process.cwd(), 'src/scss/partials/_document.scss'), 'utf8');

describe('desktop media sizing contract', () => {
    test('uses the tdesktop media limits for desktop branches', () => {
        expect(MEDIA_SIZE_LIMITS).toMatchObject({
            messageMaxWidth: 430,
            messageMinWidth: 160,
            mediaMaxWidth: 430,
            mediaMinSize: 100,
            gifMaxWidth: 320,
            roundMaxSize: 240,
            stickerMaxSize: 224,
            fileMinWidth: 268
        });
        expect(mediaSizes.sizes.desktop.regular.width).toBe(430);
        expect(mediaSizes.sizes.desktop.webpage.width).toBe(430);
        expect(mediaSizes.sizes.desktop.gif.width).toBe(320);
        expect(mediaSizes.sizes.desktop.round.width).toBe(240);
        expect(mediaSizes.sizes.desktop.staticSticker.width).toBe(224);
        expect(mediaSizes.sizes.desktop.documentName.width).toBe(268);
    });

    test('keeps aspect ratio while expanding a normal media box', () => {
        const element = document.createElement('div');
        setAttachmentSize({
            photo: {_:'photo'},
            element,
            boxWidth: MEDIA_SIZE_LIMITS.mediaMaxWidth,
            boxHeight: MEDIA_SIZE_LIMITS.mediaMaxWidth,
            size: makeMediaSize(1200, 600)
        });
        expect(element.style.width).toBe('430px');
        expect(element.style.height).toBe('215px');
    });

    test('keeps small media at the shared minimum size', () => {
        const element = document.createElement('div');
        setAttachmentSize({
            photo: {_:'photo'},
            element,
            boxWidth: 40,
            boxHeight: 40,
            size: makeMediaSize(20, 20)
        });
        expect(element.style.width).toBe('100px');
        expect(element.style.height).toBe('100px');
    });

    test('expands desktop audio while retaining the mobile cap', () => {
        expect(getAudioWaveformWidth(60, false)).toBe(430);
        expect(getAudioWaveformWidth(10, false)).toBe(268);
        expect(getAudioWaveformWidth(60, true)).toBe(190);
        expect(audioSource).toContain('media-file-min-width');
        expect(documentSource).toContain('media-file-min-width');
    });

    test('widens media-bearing bubbles without changing narrow special-media caps', () => {
        expect(chatBubbleSource).toContain('&.has-webpage');
        expect(chatBubbleSource).toContain('--max-width: 100%');
        expect(chatBubbleSource).toContain('media-gif-max-width');
        expect(chatBubbleSource).toContain('media-round-max-size');
        expect(chatBubbleSource).toContain('media-sticker-max-size');
        expect(chatBubbleSource).toContain('media-max-width');
    });
});
