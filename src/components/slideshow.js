import SwipeHandler from '@components/swipeHandler';
import styles from '@components/slideshow.module.scss';
import classNames from '@helpers/string/classNames';
import {fastRaf} from '@helpers/schedulers';
import findUpClassName from '@helpers/dom/findUpClassName';
import Icon from '@components/icon';
import {appendContent} from '@components/sharedMedia/dom';

const SCALE = 1;
const TRANSLATE_TEMPLATE = 'translate({x}, 0)';

export default function Slideshow(props = {}) {
  const items = props.items || [];
  const container = document.createElement('div');
  let index = props.initialIndex || 0;
  let isSwiping = false;
  let noTransition = false;
  let width = 0;
  let x = 0;
  let lastDiffX = 0;
  let minX = 0;
  container.className = classNames(styles.Slideshow, items.length <= 1 && styles.IsSingle, props.class);
  const itemsContainer = document.createElement('div');
  itemsContainer.className = styles.Items;
  const tabs = document.createElement('div');
  tabs.className = styles.Tabs;
  const itemElements = [];
  const tabElements = [];

  items.forEach((item, itemIndex) => {
    const itemElement = document.createElement('div');
    itemElement.className = styles.Item;
    if(Math.abs(itemIndex - index) < 5) appendContent(itemElement, props.children?.(item, itemIndex));
    itemElements.push(itemElement);
    itemsContainer.append(itemElement);
    const tab = document.createElement('div');
    tab.className = classNames(styles.Tab, itemIndex === index && styles.Active);
    tabElements.push(tab);
    tabs.append(tab);
  });
  const update = () => {
    itemsContainer.style.transform = TRANSLATE_TEMPLATE.replace('{x}', `${-index * 100}%`);
    container.classList.toggle(styles.IsSwiping, isSwiping);
    container.classList.toggle(styles.NoTransition, noTransition);
    tabElements.forEach((tab, tabIndex) => tab.classList.toggle(styles.Active, tabIndex === index));
    itemElements.forEach((item, itemIndex) => {
      if(Math.abs(itemIndex - index) < 5 && !item.childNodes.length) appendContent(item, props.children?.(items[itemIndex], itemIndex));
    });
  };
  const changeIndex = (nextIndex) => {
    if(nextIndex < 0 || nextIndex >= items.length || nextIndex === index) return;
    index = nextIndex;
    update();
    props.onIndexChange?.(index);
  };
  const handlePrev = (event) => {
    event?.stopPropagation();
    changeIndex(index - 1);
  };
  const handleNext = (event) => {
    event?.stopPropagation();
    changeIndex(index + 1);
  };
  container.addEventListener('click', (event) => {
    if(isSwiping || findUpClassName(event.target, styles.Arrow)) return;
    const rect = container.getBoundingClientRect();
    const position = event.clientX - rect.left;
    if(position < rect.width / 3) handlePrev(event);
    else if(position > rect.width * 2 / 3) handleNext(event);
    else props.onClick?.(index);
  });
  const prev = document.createElement('div');
  prev.className = classNames(styles.Arrow, styles.ArrowPrev);
  prev.append(Icon('avatarprevious', styles.ArrowIcon));
  prev.addEventListener('click', handlePrev);
  const next = document.createElement('div');
  next.className = classNames(styles.Arrow, styles.ArrowNext);
  next.append(Icon('avatarnext', styles.ArrowIcon));
  next.addEventListener('click', handleNext);
  container.append(itemsContainer, tabs, prev, next);

  const swipeHandler = new SwipeHandler({
    element: container,
    onSwipe: (xDiff) => {
      xDiff *= -1;
      lastDiffX = xDiff;
      let lastX = x + xDiff * -SCALE;
      if(lastX > 0) lastX = 0;
      else if(lastX < minX) lastX = minX;
      itemsContainer.style.transform = TRANSLATE_TEMPLATE.replace('{x}', `${lastX}px`);
      return false;
    },
    verifyTouchTarget: () => items.length > 1,
    onFirstSwipe: () => {
      const rect = itemsContainer.getBoundingClientRect();
      width = rect.width;
      minX = -width * (items.length - 1);
      x = rect.left - container.getBoundingClientRect().left;
      itemsContainer.style.transform = TRANSLATE_TEMPLATE.replace('{x}', `${x}px`);
      isSwiping = true;
      noTransition = true;
      update();
    },
    onReset: () => {
      const addIndex = Math.ceil(Math.abs(lastDiffX) / (width / SCALE)) * (lastDiffX >= 0 ? 1 : -1);
      noTransition = false;
      fastRaf(() => {
        index = Math.max(0, Math.min(items.length - 1, index + addIndex));
        isSwiping = false;
        update();
      });
    }
  });
  container.dispose = () => swipeHandler.removeListeners();
  update();
  return container;
}
