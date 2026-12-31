import {placeMessageAttachment} from '@components/chat/messageAttachmentLayout';
import {setAttachmentLayoutWidth, setStoryAttachmentSize} from '@helpers/setAttachmentSize';
import backend from '@backend';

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
  const storyPeerId = backend.model.peer.peerId(messageMedia.peer);
  const replyContainer = await getStoryReplyIfExpired(storyPeerId, storyId, false, true);

  if(replyContainer) {
    bubble.classList.add('is-expired-story');
    messageDiv.append(replyContainer);
    messageDiv.classList.add('expired-story-message', 'is-empty');

    return {
      attachmentInserted: false,
      attachmentLayoutWidthSet: false,
      isExpired: true,
      mediaRequiresMessageDiv: true,
      storyPeerId
    };
  }

  bubble.classList.add('photo', 'story');
  setStoryAttachmentSize(attachment, storySize, withReplies);
  setAttachmentLayoutWidth(bubbleContainer, attachment);
  placeMessageAttachment({messageDiv, attachment, invertMedia});
  renderPreview({attachment, storyId, storyPeerId});

  return {
    attachmentInserted: true,
    attachmentLayoutWidthSet: true,
    canHaveTail: !isMessageEmpty,
    isExpired: false,
    mediaRequiresMessageDiv: false,
    storyPeerId
  };
}
