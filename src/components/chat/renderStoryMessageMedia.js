import {setAttachmentParentMaxWidth, setStoryAttachmentSize} from '@helpers/setAttachmentSize';

export default function renderStoryMessageMedia({
  attachment,
  bubble,
  bubbleContainer,
  storySize,
  withReplies,
  isMessageEmpty,
  renderPreview
}) {
  bubble.classList.add('photo', 'story');
  setStoryAttachmentSize(attachment, storySize, withReplies);
  setAttachmentParentMaxWidth(bubbleContainer, attachment);
  renderPreview();

  return {
    canHaveTail: !isMessageEmpty
  };
}
