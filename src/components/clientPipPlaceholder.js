import classNames from '@helpers/string/classNames';
import I18n from '@lib/langPack';
import styles from './clientPipPlaceholder.module.scss';

export default function ClientPipPlaceholder(props = {}) {
  const screen = document.createElement('div');
  screen.className = styles.screen;
  const content = document.createElement('div');
  content.className = styles.content;
  const title = document.createElement('div');
  title.className = styles.title;
  title.textContent = I18n.format('ClientPip.PlaceholderTitle', true);
  const description = document.createElement('div');
  description.className = styles.description;
  description.textContent = I18n.format('ClientPip.PlaceholderDescription', true);
  const button = document.createElement('button');
  button.className = classNames('btn-primary', 'btn-color-primary', styles.button);
  button.textContent = I18n.format('ClientPip.ReturnToTab', true);
  button.addEventListener('click', () => props.onReturn?.());
  content.append(title, description, button);
  screen.append(content);
  return screen;
}
