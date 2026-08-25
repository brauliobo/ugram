import {getOverlayRoot} from '@helpers/appWindow';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import {doubleRaf, fastRafPromise} from '@helpers/schedulers';
import contextMenuController from '@helpers/contextMenuController';
import {i18n} from '@lib/langPack';
import {IconTsx} from '@components/iconTsx';
import Scrollable from '@components/scrollable2';
import LazyLoadQueue from '@components/lazyLoadQueue';
import SuperStickerRenderer from '@components/emoticonsDropdown/tabs/SuperStickerRenderer';
import rootScope from '@lib/rootScope';
import classNames from '@helpers/string/classNames';
import {positionMenuTrigger} from '@helpers/positionMenu';
import {appendContent} from '@helpers/dom/appendContent';

const cleanForSearch = (text) => text.toLowerCase().replace(/[\s+/\\_-]/g, '').trim();

function getChildElement(children) {
  const value = typeof children === 'function' ? children() : children;
  if(value instanceof Node) {
    return value;
  }
  if(Array.isArray(value)) {
    return value.find((item) => item instanceof Node);
  }
}

function getFilteredOptions(props, search) {
  const options = typeof props.options === 'function' ? props.options() : props.options;
  const hasSearch = !!props.optionSearchText;
  if(!search || !hasSearch) {
    return options.map((option) => ({option}));
  }
  const cleanSearch = cleanForSearch(search);
  const results = [];
  for(const option of options) {
    const optionText = props.optionSearchText(option);
    const cleanOptionText = cleanForSearch(optionText);
    const cleanIndex = cleanOptionText.indexOf(cleanSearch);
    if(cleanIndex === -1) {
      continue;
    }
    let searchIndex = 0;
    let optionIndex = 0;
    let matchStart = -1;
    while(searchIndex < cleanSearch.length && optionIndex < optionText.length) {
      const cleanChar = cleanForSearch(optionText[optionIndex]);
      if(cleanChar === cleanSearch[searchIndex]) {
        if(matchStart === -1) {
          matchStart = optionIndex;
        }
        searchIndex++;
        if(searchIndex === cleanSearch.length) {
          results.push({option, highlight: {start: matchStart, end: optionIndex + 1}});
          break;
        }
      }
      else if(matchStart !== -1) {
        searchIndex = 0;
        matchStart = -1;
      }
      optionIndex++;
    }
  }
  return results;
}

export function ButtonMenuSelectText(props) {
  if(!props.highlight) {
    return document.createTextNode(props.text);
  }
  const {start, end} = props.highlight;
  const fragment = document.createDocumentFragment();
  if(start > 0) {
    const faded = document.createElement('span');
    faded.className = 'btn-menu-select-text-faded';
    faded.textContent = props.text.slice(0, start);
    fragment.append(faded);
  }
  fragment.append(document.createTextNode(props.text.slice(start, end)));
  if(end < props.text.length) {
    const faded = document.createElement('span');
    faded.className = 'btn-menu-select-text-faded';
    faded.textContent = props.text.slice(end);
    fragment.append(faded);
  }
  return fragment;
}

function createOptionElement(props, filteredOption, chosenKeys, stickerRenderer) {
  const option = filteredOption.option;
  const optionKey = props.optionKey(option);
  const renderProps = {
    option,
    chosen: chosenKeys.has(optionKey),
    stickerRenderer,
    highlight: filteredOption.highlight,
    optionText: props.optionSearchText?.(option)
  };
  const item = document.createElement('div');
  item.className = 'btn-menu-item';
  item.tabIndex = 0;
  item.addEventListener('click', (event) => {
    event.preventDefault();
    const value = typeof props.value === 'function' ? props.value() : props.value;
    const options = typeof props.options === 'function' ? props.options() : props.options;
    const currentKeys = new Set(value.map((it) => props.optionKey(it)));
    if(props.deselectAllOnFirstSelect && value.length === options.length) {
      props.onValueChange([option]);
    }
    else if(currentKeys.has(optionKey)) {
      props.onValueChange(value.filter((it) => props.optionKey(it) !== optionKey));
    }
    else if(props.single) {
      props.onValueChange([option]);
    }
    else {
      props.onValueChange([...value, option]);
    }
  });
  const rendered = props.renderOption?.(renderProps);
  if(rendered === undefined) {
    const text = document.createElement('span');
    text.className = 'btn-menu-item-text';
    text.textContent = renderProps.optionText ?? String(option);
    item.append(text);
  }
  else {
    appendContent(item, rendered);
  }
  return item;
}

function createMenuElement(props) {
  const menu = document.createElement('div');
  menu.className = classNames('btn-menu', 'btn-menu-select', props.class);
  const hasSearch = !!props.optionSearchText;
  let search = '';
  let scrollable;
  let stickerRenderer;
  let lazyLoadQueue;
  if(props.needStickerRenderer) {
    lazyLoadQueue = new LazyLoadQueue();
    stickerRenderer = new SuperStickerRenderer({
      regularLazyLoadQueue: lazyLoadQueue,
      group: 'none',
      managers: rootScope.managers,
      intersectionObserverInit: {root: scrollable},
      visibleRenderOptions: Object.assign({play: false, width: 20, height: 20}, props.stickerOptions),
      withLock: false
    });
  }
  const render = () => {
    menu.replaceChildren();
    if(hasSearch) {
      const searchItem = document.createElement('div');
      searchItem.className = 'btn-menu-item btn-menu-search';
      searchItem.append(IconTsx({icon: 'search', class: 'btn-menu-item-icon'}));
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'btn-menu-item-input';
      input.placeholder = i18n('Search').textContent;
      input.value = search;
      input.addEventListener('input', () => {
        search = input.value;
        render();
        inputField?.focus();
      });
      searchItem.append(input);
      menu.append(searchItem);
      const delimiter = document.createElement('div');
      delimiter.className = 'btn-menu-search-delimiter';
      menu.append(delimiter);
      inputField = input;
    }
    const filtered = getFilteredOptions(props, search);
    const height = document.createElement('div');
    height.className = 'btn-menu-search-scrollable';
    height.style.height = `${10 + Math.min(1 + filtered.length, 7.5) * 32}px`;
    const value = typeof props.value === 'function' ? props.value() : props.value;
    const options = typeof props.options === 'function' ? props.options() : props.options;
    const chosenKeys = new Set(value.map((it) => props.optionKey(it)));
    const content = document.createDocumentFragment();
    if(!props.single) {
      const selectAll = document.createElement('div');
      selectAll.className = 'btn-menu-item';
      selectAll.tabIndex = 0;
      selectAll.append(IconTsx({icon: 'checkround', class: 'btn-menu-item-icon'}));
      selectAll.append(Object.assign(document.createElement('span'), {className: 'btn-menu-item-text', textContent: i18n('SelectAll2').textContent}));
      selectAll.addEventListener('click', () => props.onValueChange(options));
      content.append(selectAll);
    }
    for(const filteredOption of filtered) {
      content.append(createOptionElement(props, filteredOption, chosenKeys, stickerRenderer));
    }
    scrollable = Scrollable({axis: 'y', children: content});
    height.append(scrollable);
    menu.append(height);
  };
  let inputField;
  render();
  menu.destroy = () => {
    scrollable?.destroy?.();
    stickerRenderer?.destroy?.();
    lazyLoadQueue?.clear?.();
  };
  return menu;
}

export function createButtonMenuSelect(props) {
  let menu;
  let closeTimeout;
  let tempId = 0;
  let opened = false;
  const close = () => {
    if(opened) {
      contextMenuController.close();
    }
  };
  const open = async(triggerEl) => {
    if(opened) {
      return;
    }
    const currentId = ++tempId;
    if(closeTimeout) {
      clearTimeout(closeTimeout);
      closeTimeout = undefined;
      return;
    }
    await fastRafPromise();
    if(currentId !== tempId) {
      return;
    }
    menu?.destroy?.();
    menu = createMenuElement(props);
    if(props.single) {
      attachClickEvent(menu, close);
    }
    props.onToggleMenu?.(true);
    menu.classList.add(props.direction);
    positionMenuTrigger(triggerEl, menu, props.direction, {top: 8});
    getOverlayRoot().append(menu);
    await fastRafPromise();
    contextMenuController.openBtnMenu(menu, () => {
      ++tempId;
      clearTimeout(closeTimeout);
      closeTimeout = undefined;
      props.onToggleMenu?.(false);
      opened = false;
      closeTimeout = window.setTimeout(() => {
        closeTimeout = undefined;
        menu?.remove();
        menu?.destroy?.();
        menu = undefined;
      }, 300);
    });
    opened = true;
    await doubleRaf();
    menu.querySelector('.btn-menu-item-input')?.focus();
  };
  return {open, close};
}

export function ButtonMenuSelect(props) {
  const child = getChildElement(props.children);
  if(!child) {
    return child;
  }
  const {open} = createButtonMenuSelect(props);
  const clean = attachClickEvent(child, (event) => {
    if(event.target.closest('.btn-menu')) {
      return;
    }
    open(child);
  });
  child.destroy = () => {
    clean?.();
  };
  return child;
}
