import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import renderStoryMessageMedia from '@components/chat/renderStoryMessageMedia';
import mediaSizes from '@helpers/mediaSizes';

describe('story message media rendering', () => {
  test.each([
    ['desktop', mediaSizes.sizes.desktop.story, false, '242px', '430px'],
    ['desktop with replies', mediaSizes.sizes.desktop.story, true, '320px', '430px'],
    ['handheld', mediaSizes.sizes.handhelds.story, false, '191px', '340px'],
    ['handheld with replies', mediaSizes.sizes.handhelds.story, true, '320px', '340px']
  ])('renders %s through the live story integration', (_surface, storySize, withReplies, width, height) => {
    const attachment = document.createElement('div');
    const bubble = document.createElement('div');
    const bubbleContainer = document.createElement('div');
    const renderPreview = vi.fn();

    const result = renderStoryMessageMedia({
      attachment,
      bubble,
      bubbleContainer,
      storySize,
      withReplies,
      isMessageEmpty: true,
      renderPreview
    });

    expect(attachment.style.width).toBe(width);
    expect(attachment.style.height).toBe(height);
    expect(bubbleContainer.style.maxWidth).toBe(`min(100%, ${width})`);
    expect(bubble.classList.contains('photo')).toBe(true);
    expect(bubble.classList.contains('story')).toBe(true);
    expect(result.canHaveTail).toBe(false);
    expect(renderPreview).toHaveBeenCalledOnce();
  });

  test('preserves the tail for a story with message content', () => {
    const result = renderStoryMessageMedia({
      attachment: document.createElement('div'),
      bubble: document.createElement('div'),
      bubbleContainer: document.createElement('div'),
      storySize: mediaSizes.sizes.desktop.story,
      withReplies: false,
      isMessageEmpty: false,
      renderPreview: vi.fn()
    });

    expect(result.canHaveTail).toBe(true);
  });

  test('delegates the live messageMediaStory branch with reply-aware sizing', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/components/chat/bubbles.js'), 'utf8');
    const storyCaseStart = source.indexOf("case 'messageMediaStory':");
    const storyCaseEnd = source.indexOf("case 'messageMediaGiveawayResults':", storyCaseStart);
    const storyCase = source.slice(storyCaseStart, storyCaseEnd);

    expect(storyCaseStart).toBeGreaterThan(-1);
    expect(storyCaseEnd).toBeGreaterThan(storyCaseStart);
    expect(storyCase).toContain('renderStoryMessageMedia({');
    expect(storyCase).toContain('storySize: mediaSizes.active.story');
    expect(storyCase).toContain('withReplies,');
    expect(storyCase).toContain('renderPreview: () => this.wrapStory({');
    expect(storyCase).not.toContain('setStoryAttachmentSize');
    expect(storyCase).not.toMatch(/style\.(?:width|height)\s*=/);
  });
});
