import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import prepareAlbum from '@components/prepareAlbum';
import {makeMediaSize} from '@helpers/mediaSize';
import mediaSizes, {MEDIA_SIZE_LIMITS} from '@helpers/mediaSizes';
import setAttachmentSize, {setAttachmentAspectRatio} from '@helpers/setAttachmentSize';

const chatBubbleSource = readFileSync(resolve(process.cwd(), 'src/scss/partials/_chatBubble.scss'), 'utf8');
const chatSource = readFileSync(resolve(process.cwd(), 'src/scss/partials/_chat.scss'), 'utf8');
const photoWrapperSource = readFileSync(resolve(process.cwd(), 'src/components/wrappers/photo.js'), 'utf8');

describe('media sizing regression', () => {
  test('setAttachmentAspectRatio sets positive aspect ratio and ignores invalid dimensions', () => {
    const el = document.createElement('div');
    setAttachmentAspectRatio(el, 695, 390);
    expect(el.style.getPropertyValue('--message-attachment-aspect-ratio')).toBe('695 / 390');

    const invalid = document.createElement('div');
    setAttachmentAspectRatio(invalid, 0, 200);
    expect(invalid.style.getPropertyValue('--message-attachment-aspect-ratio')).toBe('');
  });

  test('setAttachmentSize populates aspect ratio for landscape and portrait-fitted media', () => {
    const landscape = document.createElement('div');
    const landscapeRes = setAttachmentSize({
      photo: {_: 'document', type: 'video', w: 720, h: 405},
      element: landscape,
      boxWidth: MEDIA_SIZE_LIMITS.mediaMaxWidth,
      boxHeight: MEDIA_SIZE_LIMITS.mediaMaxWidth,
      size: makeMediaSize(720, 405)
    });
    expect(landscapeRes.isFit).toBe(true);
    expect(landscape.style.width).toBe('430px');
    expect(landscape.style.getPropertyValue('--message-attachment-aspect-ratio')).toBe(`${landscapeRes.size.width} / ${landscapeRes.size.height}`);

    const portrait = document.createElement('div');
    const portraitRes = setAttachmentSize({
      photo: {_: 'document', type: 'video', w: 360, h: 640},
      element: portrait,
      boxWidth: MEDIA_SIZE_LIMITS.mediaMaxWidth,
      boxHeight: MEDIA_SIZE_LIMITS.mediaMaxWidth,
      size: makeMediaSize(360, 640),
      message: {message: 'Broadcast caption text'}
    });
    expect(portraitRes.isFit).toBe(false);
    expect(portrait.style.width).toBe('320px');
    expect(portrait.style.height).toBe('430px');
    expect(portrait.style.getPropertyValue('--message-attachment-aspect-ratio')).toBe('320 / 430');
  });

  test('prepareAlbum writes --message-attachment-aspect-ratio matching computed album dimensions', () => {
    const container = document.createElement('div');
    const {width, height, items} = prepareAlbum({
      container,
      items: [
        {w: 800, h: 600},
        {w: 800, h: 600}
      ],
      maxWidth: mediaSizes.sizes.desktop.album.width,
      minWidth: 100,
      spacing: 1,
      forMedia: true
    });

    expect(items).toHaveLength(2);
    expect(container.style.width).toBe(`${width}px`);
    expect(container.style.height).toBe(`${height}px`);
    expect(container.style.getPropertyValue('--message-attachment-aspect-ratio')).toBe(`${width} / ${height}`);
  });

  test('wrapPhoto tags fitted aspecter with has-aspect-ratio and --media-aspecter-ratio', () => {
    expect(photoWrapperSource).toContain("aspecter.classList.add('media-container-aspecter', 'has-aspect-ratio')");
    expect(photoWrapperSource).toContain("aspecter.style.setProperty('--media-aspecter-ratio'");
  });

  test('chat bubble SCSS adapts single media, albums, and webpage previews to bubble width without cropping', () => {
    expect(chatSource).toContain('--message-media-max-height: min(540px, 65vh)');

    // Single photo/video adaptive full-width rules + portrait height cap + contain framing
    expect(chatBubbleSource).toMatch(/&\.photo:not\(\.story\):not\(\.is-album\),\s*&\.video:not\(\.round\):not\(\.is-album\)\s*\{\s*\.attachment\s*\{[\s\S]*?min-width:\s*100%;[\s\S]*?max-width:\s*100%;[\s\S]*?aspect-ratio:\s*var\(--message-attachment-aspect-ratio\);[\s\S]*?height:\s*auto !important;[\s\S]*?max-height:\s*var\(--message-media-max-height,\s*#\{\$media-max-width\}\);/);
    expect(chatBubbleSource).toContain('.attachment:not(.media-container-fitted) > :is(.media-photo, .media-video)');
    expect(chatBubbleSource).toContain('object-fit: contain;');

    // Fitted aspecter scales cleanly to container height
    expect(chatBubbleSource).toMatch(/&-aspecter\s*\{[\s\S]*?&\.has-aspect-ratio\s*\{[\s\S]*?height:\s*100% !important;[\s\S]*?width:\s*auto !important;[\s\S]*?aspect-ratio:\s*var\(--media-aspecter-ratio\);/);

    // Albums adapt responsively while preserving mosaic proportions
    expect(chatBubbleSource).toMatch(/&\.is-album\s*\{\s*\.attachment\s*\{[\s\S]*?min-width:\s*100%;[\s\S]*?max-width:\s*100%;[\s\S]*?aspect-ratio:\s*var\(--message-attachment-aspect-ratio\);[\s\S]*?height:\s*auto !important;/);

    // Large webpage previews adapt to resizer width while excluding small thumbs/docs/rounds
    expect(chatBubbleSource).toMatch(/&:not\(\.has-square-photo\)\s*&-preview:not\(&-preview-with-document\):not\(\.is-round\)\s*\{[\s\S]*?min-width:\s*100%;[\s\S]*?max-width:\s*100%;[\s\S]*?aspect-ratio:\s*var\(--message-attachment-aspect-ratio\);[\s\S]*?height:\s*auto !important;/);
  });
});
