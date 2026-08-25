import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import mediaSizes, { getAudioWaveformWidth, makeStoryMediaSize, MEDIA_SIZE_LIMITS } from '@helpers/mediaSizes';
import setAttachmentSize, {getStoryAttachmentSize, setAttachmentLayoutWidth, setStoryAttachmentSize} from '@helpers/setAttachmentSize';
import { makeMediaSize } from '@helpers/mediaSize';

const chatBubbleSource = readFileSync(resolve(process.cwd(), 'src/scss/partials/_chatBubble.scss'), 'utf8');
const audioSource = readFileSync(resolve(process.cwd(), 'src/scss/partials/_audio.scss'), 'utf8');
const documentSource = readFileSync(resolve(process.cwd(), 'src/scss/partials/_document.scss'), 'utf8');
const REPLIES_FOOTER_MIN_WIDTH = 240;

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
            fileMinWidth: 320
        });
        expect(mediaSizes.sizes.desktop.regular.width).toBe(430);
        expect(mediaSizes.sizes.desktop.webpage.width).toBe(430);
        expect(mediaSizes.sizes.desktop.gif.width).toBe(320);
        expect(mediaSizes.sizes.desktop.round.width).toBe(240);
        expect(mediaSizes.sizes.desktop.staticSticker.width).toBe(224);
        expect(mediaSizes.sizes.desktop.documentName.width).toBe(320);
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
        expect(element.style.getPropertyValue('--message-attachment-aspect-ratio')).toBe('430 / 215');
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

    test('derives native 9:16 story boxes from each regular media height', () => {
        expect(makeStoryMediaSize(430)).toMatchObject({width: 242, height: 430});
        expect(mediaSizes.sizes.desktop.story).toMatchObject({width: 242, height: 430});
        expect(mediaSizes.sizes.handhelds.story).toMatchObject({width: 191, height: 340});
    });

    test.each([
        ['desktop', mediaSizes.sizes.desktop.story, '242px', '430px'],
        ['handheld', mediaSizes.sizes.handhelds.story, '191px', '340px']
    ])('applies the centralized %s story box to plain stories', (_name, storySize, width, height) => {
        const element = document.createElement('div');
        setStoryAttachmentSize(element, storySize);
        expect(element.style.width).toBe(width);
        expect(element.style.height).toBe(height);
    });

    test.each([
        ['desktop', mediaSizes.sizes.desktop.story, 320, '430px'],
        ['handheld', mediaSizes.sizes.handhelds.story, 340, '340px']
    ])('expands %s stories with replies to the footer-compatible width', (_name, storySize, width, height) => {
        const element = document.createElement('div');
        const resolvedSize = getStoryAttachmentSize(storySize, true);
        setStoryAttachmentSize(element, storySize, true);
        expect(resolvedSize).toMatchObject({width, height: storySize.height});
        expect(resolvedSize.width).toBeGreaterThanOrEqual(REPLIES_FOOTER_MIN_WIDTH);
        expect(element.style.width).toBe(`${width}px`);
        expect(element.style.height).toBe(height);
    });

    test('propagates the reply-aware handheld story width to its bubble container', () => {
        const attachment = document.createElement('div');
        const parent = document.createElement('div');
        setStoryAttachmentSize(attachment, mediaSizes.sizes.handhelds.story, true);
        setAttachmentLayoutWidth(parent, attachment);
        expect(parent.style.getPropertyValue('--message-attachment-width')).toBe('340px');
        expect(parent.style.maxWidth).toBe('');
    });

    test('expands desktop audio while retaining the mobile cap', () => {
        expect(getAudioWaveformWidth(60, false)).toBe(430);
        expect(getAudioWaveformWidth(10, false)).toBe(320);
        expect(getAudioWaveformWidth(60, true)).toBe(190);
        expect(audioSource).toContain('media-file-min-width');
        expect(documentSource).toContain('media-file-min-width');
    });

    test('widens media-bearing bubbles without changing narrow special-media caps', () => {
        expect(chatBubbleSource).toContain('&.has-webpage');
        expect(chatBubbleSource).toContain('--max-width: var(--message-bubble-max-width)');
        expect(chatBubbleSource).toContain('aspect-ratio: var(--message-attachment-aspect-ratio)');
        expect(chatBubbleSource).toContain('--max-content-width: var(--message-bubble-max-width)');
        expect(chatBubbleSource).toContain('media-gif-max-width');
        expect(chatBubbleSource).toContain('media-round-max-size');
        expect(chatBubbleSource).toContain('media-sticker-max-size');
        expect(chatBubbleSource).toContain('media-max-width');
    });
});
