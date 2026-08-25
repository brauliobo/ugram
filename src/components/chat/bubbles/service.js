import classNames from '@helpers/string/classNames';
import styles from '@components/chat/bubbles/service.module.scss';
import wrapMessageActionTextNew from '@components/wrappers/messageActionTextNew';

export function createServiceBubble({className, message} = {}) {
  const element = document.createElement('div');
  const text = document.createElement('div');
  let updateId = 0;

  element.className = classNames(styles.wrap, className);
  text.className = styles.text;
  element.append(text);

  const update = async(nextMessage) => {
    const currentUpdateId = ++updateId;
    const content = await wrapMessageActionTextNew({message: nextMessage});
    if(currentUpdateId !== updateId)
      return;
    text.replaceChildren(content);
  };

  if(message)
    void update(message);

  return {
    content: element,
    destroy() {
      ++updateId;
      element.remove();
    },
    element,
    text,
    update
  };
}
