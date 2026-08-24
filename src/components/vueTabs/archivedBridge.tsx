import {render} from 'solid-js/web';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import {getArchiveContextMenuButtons} from '@components/archiveDialogContextMenu';
import appDialogsManager from '@lib/appDialogsManager';
import {FOLDER_ID_ARCHIVE, type REAL_FOLDER_ID} from '@appManagers/constants';
import StoriesList from '@components/stories/list';
import {fastSmoothScrollToStart} from '@helpers/fastSmoothScroll';
import type {ArchivedBridge, ArchivedDialogListHandle, ArchivedStoriesHandle, ArchivedTabBridge} from '@components/vueTabs/archivedModel';

function createDialogList(filterId: REAL_FOLDER_ID): ArchivedDialogListHandle {
  if(!appDialogsManager.xds[filterId]) {
    const {ul, scrollable} = appDialogsManager.l({
      title: undefined,
      id: filterId,
      localId: filterId
    });
    scrollable.append(ul);
  }
  const list = appDialogsManager.xds[filterId];
  return {
    scrollable: list.scrollable,
    clear: () => list.clear(),
    destroy: () => {
      list.destroy();
      delete appDialogsManager.xds[filterId];
    }
  };
}

function mountStoriesList(options: {
  container: HTMLElement,
  foldInto: HTMLElement,
  setScrolledOn: HTMLElement,
  getScrollable: () => HTMLElement,
  listenWheelOn: HTMLElement,
  onExpand: () => void
}): ArchivedStoriesHandle {
  const dispose = render(() => StoriesList({
    foldInto: options.foldInto,
    setScrolledOn: options.setScrolledOn,
    getScrollable: options.getScrollable,
    listenWheelOn: options.listenWheelOn,
    archive: true,
    offsetX: -64,
    resizeCallback: () => {},
    onExpand: () => {
      fastSmoothScrollToStart(options.getScrollable(), 'y');
      options.onExpand();
    }
  }), options.container);
  return {
    element: options.container,
    destroy: dispose
  };
}

export function createArchivedLegacyBridge(): ArchivedBridge {
  return {
    getCurrentFilterId: () => appDialogsManager.filterId as REAL_FOLDER_ID,
    createDialogList,
    setActiveFilter: async(filterId: REAL_FOLDER_ID): Promise<void> => {
      await appDialogsManager.setFilterIdAndChangeTab(filterId);
    },
    mountStoriesList,
    createMenu: (tab: ArchivedTabBridge) => ({
      element: ButtonMenuToggle({
        listenerSetter: tab.listenerSetter,
        icon: 'more',
        buttons: getArchiveContextMenuButtons(),
        direction: 'bottom-left'
      })
    })
  };
}

export const ARCHIVED_FILTER_ID = FOLDER_ID_ARCHIVE;
