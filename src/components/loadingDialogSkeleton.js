import styles from '@components/loadingDialogSkeleton.module.scss';

function pseudoRandomRange(seed, min, max) {
  const x = Math.sin(seed * 10000 + 999999) * 10000;
  return min + (x - Math.floor(x)) * (max - min);
}

export default function LoadingDialogSkeleton(props = {}) {
  const element = document.createElement('div');
  element.className = `${styles.Container} loading-dialog-skeleton`;
  if(props.class) element.classList.add(...props.class.split(' ').filter(Boolean));
  if(props.size) element.classList.add(styles['size' + props.size]);
  if(props.noAvatar) element.classList.add(styles.noAvatar);
  Object.assign(element.style, props.style || {});
  const avatar = document.createElement('div');
  avatar.className = styles.Avatar;
  const content = document.createElement('div');
  content.className = styles.Content;
  const title = document.createElement('div');
  title.className = styles.Title;
  const titleLeft = document.createElement('div');
  titleLeft.className = styles.TitleLeft;
  titleLeft.style.setProperty('--width', `${pseudoRandomRange(props.seed ?? 0, 100, 120) | 0}px`);
  const titleRight = document.createElement('div');
  titleRight.className = styles.TitleRight;
  titleRight.style.setProperty('--width', `${pseudoRandomRange(props.seed ?? 0, 20, 60) | 0}px`);
  title.append(titleLeft, titleRight);
  const subtitle = document.createElement('div');
  subtitle.className = styles.Subtitle;
  subtitle.style.setProperty('--width', `${pseudoRandomRange(props.seed ?? 0, 60, 200) | 0}px`);
  content.append(title, subtitle);
  element.append(avatar, content);
  const timer = setTimeout(() => element.classList.add(styles.shimmer), 1500);
  element.destroy = () => clearTimeout(timer);
  return element;
}
