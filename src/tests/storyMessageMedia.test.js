import '@helpers/peerIdPolyfill';
import renderMessageMediaStoryBranch from '@components/chat/messageMediaStory';
import {finalizeMessageAttachment} from '@components/chat/messageAttachmentLayout';
import mediaSizes from '@helpers/mediaSizes';

function createStoryFixture({storySize, withReplies, invertMedia = false, isMessageEmpty = false}) {
  const bubble = document.createElement('div');
  const bubbleContainer = document.createElement('div');
  const attachment = document.createElement('div');
  const messageDiv = document.createElement('div');
  const trailingContent = document.createElement('div');
  const getStoryReplyIfExpired = vi.fn().mockResolvedValue(undefined);
  const renderPreview = vi.fn(({attachment: previewAttachment}) => {
    expect(previewAttachment.parentElement).toBe(bubbleContainer);
    previewAttachment.append(document.createElement('img'));
  });

  messageDiv.classList.add('message');
  trailingContent.classList.add('trailing-content');
  bubbleContainer.append(messageDiv, trailingContent);

  const render = () => renderMessageMediaStoryBranch({
    messageMedia: {
      _: 'messageMediaStory',
      id: 41,
      peer: {user_id: 7}
    },
    attachment,
    bubble,
    bubbleContainer,
    messageDiv,
    storySize,
    withReplies,
    isMessageEmpty,
    invertMedia,
    getStoryReplyIfExpired,
    renderPreview
  });

  return {
    attachment,
    bubble,
    bubbleContainer,
    getStoryReplyIfExpired,
    messageDiv,
    render,
    renderPreview,
    trailingContent
  };
}

describe('messageMediaStory production branch', () => {
  test.each([
    ['desktop', mediaSizes.sizes.desktop.story, false, '304px', '540px'],
    ['desktop with replies', mediaSizes.sizes.desktop.story, true, '400px', '540px'],
    ['handheld', mediaSizes.sizes.handhelds.story, false, '191px', '340px'],
    ['handheld with replies', mediaSizes.sizes.handhelds.story, true, '340px', '340px']
  ])('renders live %s stories through production state', async(_surface, storySize, withReplies, width, height) => {
    const fixture = createStoryFixture({storySize, withReplies});
    const result = await fixture.render();

    expect(result).toMatchObject({
      attachmentInserted: true,
      attachmentLayoutWidthSet: true,
      canHaveTail: true,
      isExpired: false,
      mediaRequiresMessageDiv: false
    });
    expect(fixture.getStoryReplyIfExpired).toHaveBeenCalledWith(result.storyPeerId, 41, false, true);
    expect([...fixture.bubbleContainer.children]).toEqual([
      fixture.attachment,
      fixture.messageDiv,
      fixture.trailingContent
    ]);
    expect(fixture.attachment.style.width).toBe(width);
    expect(fixture.attachment.style.height).toBe(height);
    expect(fixture.bubbleContainer.style.getPropertyValue('--message-attachment-width')).toBe(width);
    expect(fixture.bubbleContainer.style.maxWidth).toBe('');
    expect(fixture.bubble.classList.contains('photo')).toBe(true);
    expect(fixture.bubble.classList.contains('story')).toBe(true);
    expect(fixture.renderPreview).toHaveBeenCalledOnce();

    finalizeMessageAttachment({
      messageDiv: fixture.messageDiv,
      attachment: fixture.attachment,
      invertMedia: false
    });

    expect(fixture.attachment.style.width).toBe(width);
    expect(fixture.attachment.style.height).toBe(height);
    expect(fixture.bubbleContainer.style.getPropertyValue('--message-attachment-width')).toBe(width);
    expect(fixture.attachment.classList.contains('no-brb')).toBe(true);
    expect(fixture.messageDiv.classList.contains('mt-shorter')).toBe(true);
  });

  test('keeps inverted story attachment insertion and final state ordered', async() => {
    const fixture = createStoryFixture({
      storySize: mediaSizes.sizes.desktop.story,
      withReplies: false,
      invertMedia: true
    });

    await fixture.render();
    expect([...fixture.bubbleContainer.children]).toEqual([
      fixture.messageDiv,
      fixture.attachment,
      fixture.trailingContent
    ]);

    finalizeMessageAttachment({
      messageDiv: fixture.messageDiv,
      attachment: fixture.attachment,
      invertMedia: true
    });

    expect(fixture.attachment.style.width).toBe('304px');
    expect(fixture.attachment.style.height).toBe('540px');
    expect(fixture.attachment.classList.contains('no-brt')).toBe(true);
    expect(fixture.messageDiv.classList.contains('mb-shorter')).toBe(true);
  });

  test('removes the tail when the live story has no message content', async() => {
    const fixture = createStoryFixture({
      storySize: mediaSizes.sizes.handhelds.story,
      withReplies: false,
      isMessageEmpty: true
    });

    const result = await fixture.render();

    expect(result.canHaveTail).toBe(false);
  });
});
