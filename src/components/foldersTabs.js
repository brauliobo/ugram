import Badge from '@components/badge';
import Tabs from '@components/tabs';
import wrapFolderTitle from '@components/wrappers/folderTitle';
import documentFragmentToNodes from '@helpers/dom/documentFragmentToNodes';
import {getMiddleware} from '@helpers/middleware';
import {FOLDER_ID_ALL} from '@lib/appManagers/constants';
import {i18n} from '@lib/langPack';
import {foldersSource} from '@stores/folders';
import {getFolderTitle} from '@components/sidebarLeft/foldersSidebarContent/utils';

function renderTab(item, middleware) {
  const title = item.id === FOLDER_ID_ALL ?
    i18n('FilterAllChatsShort') :
    documentFragmentToNodes(wrapFolderTitle(item.filter.title, middleware.get(), true, {textColor: 'secondary-text-color'}));
  const tab = Tabs.MenuTab({
    children: [
      Object.assign(document.createElement('span'), {className: 'text-super'}),
      Badge({tag: 'div', size: 20, color: item.notifications.muted ? 'gray' : 'primary', children: item.notifications.count})
    ]
  });
  tab.querySelector('.menu-horizontal-div-item-span').firstElementChild.append(title);
  tab.dataset.filterId = '' + item.filter.id;
  return tab;
}

export default function FoldersTabs(props = {}) {
  const middleware = getMiddleware();
  const snapshot = foldersSource.getSnapshot();
  const menu = Tabs.Menu({...props.menuProps});
  const scrollable = Tabs.MenuScrollable({...props.scrollableProps, children: menu});
  const tabs = Tabs({children: [scrollable]});
  const handleClick = (filterId) => {
    const {folderItems, onClick} = foldersSource.getSnapshot();
    const index = folderItems.findIndex((item) => item.filter.id === filterId);
    if(index !== -1) onClick?.(index);
  };
  const renderItems = (items) => {
    const current = new Map([...menu.children].map((element) => [element.dataset.filterId, element]));
    const next = items.map((item) => {
      const key = '' + item.filter.id;
      const existing = current.get(key);
      if(existing) return existing;
      const element = renderTab({...item, ...getFolderTitle(item.filter)}, middleware);
      element.addEventListener('click', () => handleClick(item.filter.id));
      return element;
    });
    menu.replaceChildren(...next);
  };
  renderItems(snapshot.folderItems);
  const gradient = props.gradientProps ? Tabs.MenuGradient(props.gradientProps) : undefined;
  if(gradient) tabs.prepend(gradient);
  const unsubscribe = foldersSource.subscribe(({folderItems}) => renderItems(folderItems));
  tabs.dispose = () => {
    unsubscribe();
    middleware.destroy();
  };
  return tabs;
}
