import getMessageThreadId from '@appManagers/utils/messages/getMessageThreadId';
import {i18n} from '@lib/langPack';
import Icon from '@components/icon';
import classNames from '@helpers/string/classNames';
import ReplyMarkupLayout from '@components/chat/bubbleParts/replyMarkupLayout';
import styles from '@components/chat/bubbleParts/continueLastTopicReplyMarkup/styles.module.scss';

export default function ContinueLastTopicReplyMarkupContent() {
  const element = document.createElement('div');
  let props = {};
  const onClick = () => {
    const messageThreadId = getMessageThreadId(props.message, {isBotforum: props.chat.isBotforum});
    if(messageThreadId) {
      props.chat.appImManager.setPeer({
        peerId: props.chat.peerId,
        threadId: messageThreadId
      });
    }
  };
  const render = () => {
    element.replaceChildren();
    props.bubble?.classList.toggle('with-reply-markup', !!props.visible);
    if(!props.visible)
      return;
    const button = ReplyMarkupLayout.Button({
      children: [i18n('ContinueLastTopic'), Icon('arrowhead', styles.ArrowIcon)],
      onClick,
      textClass: classNames(styles.Button, 'reply-markup-suggested-action')
    });
    element.append(ReplyMarkupLayout({
      children: ReplyMarkupLayout.Row({children: button})
    }));
  };
  element.feedProps = (nextProps) => {
    props = {...props, ...nextProps};
    render();
  };
  return element;
}
