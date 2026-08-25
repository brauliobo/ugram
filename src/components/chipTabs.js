import styles from '@components/chipTabs.module.scss';
import classNames from '@helpers/string/classNames';
import findUpClassName from '@helpers/dom/findUpClassName';
import {fastRaf} from '@helpers/schedulers';
import getVisibleRect from '@helpers/dom/getVisibleRect';
import Scrollable from '@components/scrollable2';
import fastSmoothScroll from '@helpers/fastSmoothScroll';
import createContextMenu from '@helpers/dom/createContextMenu';
import filterAsync from '../helpers/array/filterAsync';

let activeContext;

export function ChipTab(props = {}) {
  const ctx = activeContext;
  const element = document.createElement('div');
  element.className = classNames(styles.chip, ctx?.value === props.value && styles.active, props.class);
  element.dataset.value = props.value;
  element.addEventListener('click', (event) => ctx?.onClick(event, props.value));
  if(props.ref) props.ref(element);
  const content = typeof props.children === 'function' ? props.children() : props.children;
  if(Array.isArray(content)) element.append(...content.filter(Boolean));
  else if(content) element.append(content);
  return element;
}

export function ChipTabs(props = {}) {
  let updatedOnce = false;
  const refs = {scrollable: undefined, chosen: undefined};
  const container = document.createElement('div');
  container.className = classNames(props.class, styles.container, styles[props.view], props.view === 'primary' && styles.primary, props.center && styles.center);
  const updateChosen = (categoryEl, categoryRect) => {
    const scrollRect = refs.scrollable.getBoundingClientRect();
    refs.chosen.style.width = `${categoryRect.width}px`;
    refs.chosen.style.left = `${categoryRect.left - scrollRect.left + refs.scrollable.scrollLeft}px`;
    const visibleRect = getVisibleRect(categoryEl, refs.scrollable, false, categoryRect, undefined, true);
    if(!visibleRect || visibleRect.overflow.horizontal) {
      fastSmoothScroll({element: categoryEl, container: refs.scrollable, position: 'center', axis: 'x'});
    }
  };
  const updateCurrent = () => {
    const category = refs.scrollable?.querySelector(`[data-value="${CSS.escape(String(props.value))}"]`);
    if(category) {
      const rect = category.getBoundingClientRect();
      if(rect.width || rect.height) updateChosen(category, rect);
    }
    if(!updatedOnce) {
      refs.chosen.classList.add(styles.animate);
      updatedOnce = true;
    }
  };
  const context = {
    value: props.value,
    onClick(event, value) {
      const result = props.onChange?.(value);
      if(result === false) return;
      const category = findUpClassName(event.target, styles.chip);
      fastRaf(() => category && updateChosen(category, category.getBoundingClientRect()));
    },
    updateCurrent
  };
  const previousContext = activeContext;
  activeContext = context;
  const content = typeof props.children === 'function' ? props.children() : props.children;
  activeContext = previousContext;
  const scroll = Scrollable({axis: 'x', children: []});
  refs.scrollable = scroll;
  refs.chosen = document.createElement('div');
  refs.chosen.className = styles.chosen;
  scroll.append(refs.chosen);
  if(Array.isArray(content)) scroll.append(...content.filter(Boolean));
  else if(content) scroll.append(content);
  container.append(scroll);
  props.ref?.(container);
  fastRaf(updateCurrent);
  if(props.needIntersectionObserver && scroll.parentElement) {
    const observer = new IntersectionObserver((entries) => {
      if(entries.some((entry) => entry.isIntersecting)) {
        updateCurrent();
        observer.disconnect();
      }
    }, {threshold: 1});
    observer.observe(scroll.parentElement);
    container.destroy = () => observer.disconnect();
  }
  if(props.contextMenuButtons) {
    createContextMenu({
      listenTo: scroll,
      findElement: (event) => findUpClassName(event.target, styles.chip),
      buttons: [],
      filterButtons: async() => {
        const target = scroll.querySelector(`[data-value="${CSS.escape(String(props.value))}"]`);
        const buttons = await props.contextMenuButtons(target?.dataset.value);
        return filterAsync(buttons, async(button) => button?.verify ? await button.verify() : true);
      }
    });
  }
  return container;
}
