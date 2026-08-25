import classNames from '@helpers/string/classNames';
import styles from './featureDetailsIconSticker.module.scss';
import Icon from './icon';

export default function createFeatureDetailsIconSticker(icon, className) {
  const element = document.createElement('div');
  element.className = classNames(styles.Container, className);
  element.append(Icon(icon, styles.Icon));
  return element;
}
