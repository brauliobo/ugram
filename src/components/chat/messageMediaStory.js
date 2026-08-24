import getPeerId from '@appManagers/utils/peers/getPeerId';
import {placeMessageAttachment} from '@components/chat/messageAttachmentLayout';
import {setAttachmentParentMaxWidth, setStoryAttachmentSize} from '@helpers/setAttachmentSize';

export default async function renderMessageMediaStoryBranch({
  messageMedia,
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
}) {
  const storyId = messageMedia.id;
  const storyPeerId = getPeerId(messageMedia.peer);
  const replyContainer = await getStoryReplyIfExpired(storyPeerId, storyId, false, true);

  if(replyContainer) {
    bubble.classList.add('is-expired-story');
    messageDiv.append(replyContainer);
    messageDiv.classList.add('expired-story-message', 'is-empty');

    return {
      attachmentInserted: false,
      attachmentParentMaxWidthSet: false,
      isExpired: true,
      mediaRequiresMessageDiv: true,
      storyPeerId
    };
  }

  bubble.classList.add('photo', 'story');
  setStoryAttachmentSize(attachment, storySize, withReplies);
  setAttachmentParentMaxWidth(bubbleContainer, attachment);
  placeMessageAttachment({messageDiv, attachment, invertMedia});
  renderPreview({attachment, storyId, storyPeerId});

  return {
    attachmentInserted: true,
    attachmentParentMaxWidthSet: true,
    canHaveTail: !isMessageEmpty,
    isExpired: false,
    mediaRequiresMessageDiv: false,
    storyPeerId
  };
}
