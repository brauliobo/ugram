import {i18n} from '@lib/langPack';
import Icon from '@components/icon';
import styles from '@components/chat/bubbleParts/botforumNewTopic.module.scss';

export default function BotforumNewTopic() {
  const element = document.createElement('div');
  const iconContainer = document.createElement('div');
  const title = document.createElement('div');
  const description = document.createElement('div');
  const arrow = document.createElement('div');
  element.className = styles.Container;
  iconContainer.className = styles.IconContainer;
  iconContainer.append(Icon('add_chat', styles.Icon));
  title.className = styles.Title;
  title.append(i18n('NewTopic'));
  description.className = styles.Description;
  description.append(i18n('CreateNewTopicDescription'));
  arrow.className = styles.ArrowDownIconContainer;
  arrow.append(Icon('down'));
  element.append(iconContainer, title, description, arrow);
  return element;
}
