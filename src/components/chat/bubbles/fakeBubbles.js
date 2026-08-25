import {createChatBackground} from '@components/chat/bubbles/chatBackground';
import rootScope from '@lib/rootScope';
import themeController from '@helpers/themeController';
import classNames from '@helpers/string/classNames';
import styles from '@components/chat/bubbles/fakeBubbles.module.scss';

export function createFakeBubbles({className, contentClass, peerId} = {}) {
  const element = document.createElement('div');
  const content = document.createElement('div');
  const background = createChatBackground({
    managers: rootScope.managers,
    onHighlightColor: (hsla) => themeController.applyHighlightingColor({element, hsla}),
    peerId,
    themeController
  });
  const applyTheme = () => themeController.applyTheme(themeController.getTheme(), element);

  element.className = classNames(styles.root, className);
  content.className = classNames(styles.content, contentClass);
  element.append(background.element, content);
  applyTheme();
  rootScope.addEventListener('theme_changed', applyTheme);
  void background.update();

  return {
    content,
    destroy() {
      rootScope.removeEventListener('theme_changed', applyTheme);
      background.destroy();
      element.remove();
    },
    element
  };
}
