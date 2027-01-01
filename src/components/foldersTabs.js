import Badge from '@components/badge';
import Tabs from '@components/tabs';
import wrapFolderTitle from '@components/wrappers/folderTitle';
import classNames from '@helpers/string/classNames';
import documentFragmentToNodes from '@helpers/dom/documentFragmentToNodes';
import {getMiddleware} from '@helpers/middleware';
import deepEqual from '@helpers/object/deepEqual';
import {i18n} from '@lib/langPack';
import {foldersSource} from '@stores/folders';
import {getFolderTitle} from '@components/sidebarLeft/foldersSidebarContent/utils';
import {getFolderTitleTextColor} from '@lib/appDialogsManager/shared';
import {FOLDER_ID_ALL} from '@backend/constants';

function renderTitle(item, middleware, active = false) {
  return item.id === FOLDER_ID_ALL ?
    i18n('FilterAllChatsShort') :
    documentFragmentToNodes(wrapFolderTitle(item.filter.title, middleware.get(), true, {textColor: getFolderTitleTextColor(active)}));
}

function updateBadge(badge, notifications) {
  badge.className = classNames(
    'badge',
    'badge-20',
    notifications.muted ? 'badge-gray' : 'badge-primary',
    !notifications.count && 'is-badge-empty'
  );
  badge.textContent = notifications.count ? '' + notifications.count : '';
}

function renderTab(item, middleware, active = false) {
  const titleSpan = Object.assign(document.createElement('span'), {className: 'text-super'});
  const badge = Badge({tag: 'div', size: 20, color: item.notifications.muted ? 'gray' : 'primary', children: item.notifications.count});
  const tab = Tabs.MenuTab({
    children: [titleSpan, badge]
  });
  tab.classList.toggle('active', active);
  let titleMiddleware = middleware.get().create();
  titleSpan.append(renderTitle(item, titleMiddleware, active));
  tab.dataset.filterId = '' + item.filter.id;
  return {
    element: tab,
    title: item.filter.title,
    count: item.notifications.count,
    muted: !!item.notifications.muted,
    update(nextItem, nextActive) {
      if(nextItem.id !== FOLDER_ID_ALL && !deepEqual(this.title, nextItem.filter.title)) {
        titleMiddleware.destroy();
        titleMiddleware = middleware.get().create();
        titleSpan.replaceChildren(renderTitle(nextItem, titleMiddleware, nextActive));
        this.title = nextItem.filter.title;
      }
      const nextCount = nextItem.notifications.count;
      const nextMuted = !!nextItem.notifications.muted;
      if(this.count !== nextCount || this.muted !== nextMuted) {
        updateBadge(badge, nextItem.notifications);
        this.count = nextCount;
        this.muted = nextMuted;
      }
    },
    destroy() {
      titleMiddleware.destroy();
    }
  };
}

export default function FoldersTabs(props = {}) {
  const middleware = getMiddleware();
  const snapshot = foldersSource.getSnapshot();
  const menu = Tabs.Menu({...props.menuProps});
  const scrollable = Tabs.MenuScrollable({...props.scrollableProps, children: menu});
  const tabs = Tabs({children: [scrollable]});
  const entries = new Map();
  const handleClick = (filterId) => {
    const {folderItems, onClick} = foldersSource.getSnapshot();
    const index = folderItems.findIndex((item) => item.filter.id === filterId);
    if(index !== -1) onClick?.(index);
  };
  const renderItems = (items, selectedFolderId = foldersSource.getSnapshot().selectedFolderId) => {
    const nextKeys = new Set();
    const next = items.map((item) => {
      const key = '' + item.filter.id;
      const active = item.filter.id === selectedFolderId;
      nextKeys.add(key);
      let entry = entries.get(key);
      if(entry) {
        entry.update(item, active);
        return entry.element;
      }
      entry = renderTab({...item, ...getFolderTitle(item.filter)}, middleware, active);
      entry.element.addEventListener('click', () => handleClick(item.filter.id));
      entries.set(key, entry);
      return entry.element;
    });
    for(const [key, entry] of entries) {
      if(!nextKeys.has(key)) {
        entry.destroy();
        entries.delete(key);
      }
    }
    menu.replaceChildren(...next);
  };
  renderItems(snapshot.folderItems, snapshot.selectedFolderId);
  const gradient = props.gradientProps ? Tabs.MenuGradient(props.gradientProps) : undefined;
  if(gradient) tabs.prepend(gradient);
  const unsubscribe = foldersSource.subscribe(({folderItems, selectedFolderId}) => renderItems(folderItems, selectedFolderId));
  tabs.dispose = () => {
    unsubscribe();
    entries.clear();
    middleware.destroy();
  };
  return tabs;
}
