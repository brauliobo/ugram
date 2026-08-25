import classNames from '@helpers/string/classNames';
import {appendContent, setRef} from '@components/sharedMedia/dom';
import LottieAnimation from '@components/lottieAnimation';
import lottieLoader from '@lib/lottie/lottieLoader';
import styles from '@components/mediaHeader.module.scss';

function MediaHeader(props = {}) {
  const element = document.createElement('div');
  element.className = classNames(styles.container, props.marginBottom && styles.marginBottom, props.class);
  appendContent(element, props.children);
  return element;
}

MediaHeader.Sticker = function MediaHeaderSticker(props = {}) {
  const size = props.size || 130;
  const element = document.createElement('div');
  element.className = classNames(styles.sticker, props.class);
  element.style.setProperty('--sticker-size', `${size}px`);
  setRef(props.ref, element);
  if(props.name) {
    const animation = LottieAnimation({
      class: styles.lottie,
      size,
      lottieLoader,
      restartOnClick: props.restartOnClick ?? true,
      name: props.name,
      onPromise: (promise) => promise?.then(() => props.onReady?.())
    });
    element.append(animation);
  } else {
    appendContent(element, typeof props.element === 'function' ? props.element() : props.element);
    props.onReady?.();
  }
  return element;
};

MediaHeader.Title = function MediaHeaderTitle(props = {}) {
  const element = document.createElement('div');
  element.className = classNames(styles.title, 'text-center', 'text-overflow-wrap', props.class);
  appendContent(element, props.children);
  return element;
};

MediaHeader.Subtitle = function MediaHeaderSubtitle(props = {}) {
  const element = document.createElement('div');
  element.className = classNames(styles.subtitle, props.secondary && styles.secondary, 'text-center', props.class);
  appendContent(element, props.children);
  return element;
};

export default MediaHeader;
