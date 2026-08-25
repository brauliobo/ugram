import appDialogsManager from '@lib/appDialogsManager';
import {i18n} from '@lib/langPack';
import Section from '@components/section';
import classNames from '@helpers/string/classNames';
import Scrollable from '@components/scrollable2';

export function createSearchGroup(options) {
  const {name, type, clearable = true, className, clickable = true, autonomous = true, onFound, noIcons, middleware, scrollableX} = options;
  const list = appDialogsManager.createChatList();
  let hidden = true;
  let showingMore = false;
  let showMoreClassName;
  let nameRight;
  let placeholder;
  const nameRightElement = document.createElement('span');
  nameRightElement.className = 'cursor-pointer hover-underline';
  const updateNameRight = () => {
    nameRightElement.replaceChildren();
    if(nameRight) {
      nameRightElement.append(nameRight);
    } else if(showMoreClassName) {
      nameRightElement.append(i18n(showingMore ? 'Separator.ShowLess' : 'Separator.ShowMore'));
    } else {
      nameRightElement.remove();
      return;
    }
    nameRightElement.onclick = () => {
      if(nameRight) return;
      showingMore = !showingMore;
      updateVisibility();
      updateNameRight();
    };
  };
  const updateVisibility = () => {
    container.classList.toggle('hide', hidden);
    container.classList.toggle('is-short-5', !!showMoreClassName && !showingMore);
  };
  const container = Section({
    name,
    nameRight: nameRightElement,
    class: classNames('search-group', 'search-group-' + type, className, scrollableX && 'search-group-with-scroll'),
    innerClass: 'search-group-inner',
    contentProps: {class: 'search-group-content'},
    children: scrollableX ? Scrollable({axis: 'x', class: 'search-group-scrollable-x', children: list}) : list
  });
  container.classList.add('hide');
  updateNameRight();
  if(clickable) {
    appDialogsManager.setListClickListener({list, onFound, withContext: undefined, autonomous});
  }
  const group = {
    container,
    list,
    nameEl: container.querySelector('.sidebar-left-section-name'),
    autonomous,
    noIcons,
    createPlaceholder: undefined,
    get placeholder() {
      return placeholder;
    },
    addPlaceholder(element) {
      group.removePlaceholder();
      placeholder = element;
      container.append(element);
    },
    removePlaceholder() {
      placeholder?.remove();
      placeholder = undefined;
    },
    clear() {
      hidden = true;
      group.removePlaceholder();
      if(clearable) {
        Array.from(list.children).forEach((element) => element.dialogElement?.destroy?.() || element.remove());
      }
      updateVisibility();
    },
    setActive() {
      hidden = false;
      updateVisibility();
    },
    toggle() {
      if(list.childElementCount) group.setActive();
      else group.clear();
    },
    needShowMoreButton(toggleClassName = 'is-short-5') {
      showMoreClassName = toggleClassName;
      updateNameRight();
      updateVisibility();
    },
    setNameRight(value) {
      nameRight = value;
      updateNameRight();
    }
  };
  middleware?.onClean?.(() => {
    group.removePlaceholder();
    container.remove();
  });
  return group;
}
