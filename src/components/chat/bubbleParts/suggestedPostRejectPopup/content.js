import {i18n} from '@lib/langPack';
import rootScope from '@lib/rootScope';
import InputField from '@components/inputField';
import ripple from '@components/ripple';
import {createNativeSpace} from '@components/chat/bubbleParts/nativeDom';
import styles from '@components/chat/bubbleParts/suggestedPostRejectPopup/style.module.scss';
import backend from '@backend';

const MAX_LENGTH = 100;

export default function SuggestedPostRejectPopupContent() {
  const element = document.createElement('div');
  let props = {};
  let comment = '';
  let isFinishing = false;
  element.feedProps = (nextProps) => {
    props = {...props, ...nextProps};
    const input = new InputField({
      label: 'SuggestedPosts.RejectComment.Label',
      maxLength: MAX_LENGTH,
      onRawInput: (value) => {
        comment = value;
        button.disabled = comment.length > MAX_LENGTH;
      }
    });
    const caption = document.createElement('div');
    const button = document.createElement('button');
    caption.className = styles.Caption;
    caption.append(i18n('SuggestedPosts.RejectComment.Caption'));
    button.className = 'btn-primary btn-color-primary btn-large';
    button.type = 'button';
    button.append(i18n('SuggestedPosts.Reject'));
    ripple(button);
    button.addEventListener('click', () => {
      if(isFinishing || comment.length > MAX_LENGTH)
        return;
      isFinishing = true;
      backend.dialogs.toggleSuggestedPostApproval({
        messageId: props.messageId,
        parentPeerId: props.peerId,
        reject: true,
        rejectComment: comment || undefined
      });
      props.onFinish();
    });
    element.replaceChildren(
      createNativeSpace('0.5rem'),
      input.container,
      caption,
      createNativeSpace('2rem'),
      button,
      createNativeSpace('0.5rem')
    );
  };
  return element;
}
