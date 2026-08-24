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
            messageMaxWidth: 540,
            messageMinWidth: 200,
            mediaMaxWidth: 540,
            mediaMinSize: 100,
            gifMaxWidth: 400,
            roundMaxSize: 300,
            stickerMaxSize: 280,
            fileMinWidth: 335
        });
        expect(mediaSizes.sizes.desktop.regular.width).toBe(540);
        expect(mediaSizes.sizes.desktop.webpage.width).toBe(540);
        expect(mediaSizes.sizes.desktop.gif.width).toBe(400);
        expect(mediaSizes.sizes.desktop.round.width).toBe(300);
        expect(mediaSizes.sizes.desktop.staticSticker.width).toBe(280);
        expect(mediaSizes.sizes.desktop.documentName.width).toBe(335);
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
        expect(element.style.width).toBe('540px');
        expect(element.style.height).toBe('270px');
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
        expect(makeStoryMediaSize(540)).toMatchObject({width: 304, height: 540});
        expect(mediaSizes.sizes.desktop.story).toMatchObject({width: 304, height: 540});
        expect(mediaSizes.sizes.handhelds.story).toMatchObject({width: 191, height: 340});
    });

    test.each([
        ['desktop', mediaSizes.sizes.desktop.story, '304px', '540px'],
        ['handheld', mediaSizes.sizes.handhelds.story, '191px', '340px']
    ])('applies the centralized %s story box to plain stories', (_name, storySize, width, height) => {
        const element = document.createElement('div');
        setStoryAttachmentSize(element, storySize);
        expect(element.style.width).toBe(width);
        expect(element.style.height).toBe(height);
    });

    test.each([
        ['desktop', mediaSizes.sizes.desktop.story, 400, '540px'],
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
        expect(getAudioWaveformWidth(60, false)).toBe(540);
        expect(getAudioWaveformWidth(10, false)).toBe(335);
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
