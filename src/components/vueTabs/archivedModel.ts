import type {REAL_FOLDER_ID} from '@appManagers/constants';
import type ListenerSetter from '@helpers/listenerSetter';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';

export type ArchivedPayload = {
  previousFilterId?: REAL_FOLDER_ID
};

export type ArchivedTabBridge = VueTabBridge & {
  container: HTMLElement,
  header: HTMLElement,
  content: HTMLElement,
  title: HTMLElement,
  listenerSetter: ListenerSetter,
  scrollable: {container: HTMLElement}
};

export type ArchivedDialogListHandle = {
  scrollable: {
    container: HTMLElement,
    attachBorderListeners: (container: HTMLElement) => void
  },
  clear: () => void,
  destroy: () => void
};

export type ArchivedStoriesHandle = {
  element: HTMLElement,
  destroy: () => void
};

export type ArchivedBridge = {
  getCurrentFilterId: () => REAL_FOLDER_ID,
  createDialogList: (filterId: REAL_FOLDER_ID) => MaybePromise<ArchivedDialogListHandle>,
  setActiveFilter: (filterId: REAL_FOLDER_ID) => MaybePromise<void>,
  mountStoriesList: (options: {
    container: HTMLElement,
    foldInto: HTMLElement,
    setScrolledOn: HTMLElement,
    getScrollable: () => HTMLElement,
    listenWheelOn: HTMLElement,
    onExpand: () => void
  }) => MaybePromise<ArchivedStoriesHandle>,
  createMenu: (tab: ArchivedTabBridge) => MaybePromise<{element: HTMLElement, destroy?: () => void}>
};

export type ArchivedSnapshot = {
  filterId: REAL_FOLDER_ID,
  previousFilterId: REAL_FOLDER_ID,
  isReady: boolean,
  isRestored: boolean
};

export type ArchivedController = {
  getSnapshot: () => ArchivedSnapshot,
  open: () => Promise<ArchivedDialogListHandle>,
  restore: () => Promise<void>,
  dispose: () => Promise<void>
};

export function createArchivedController(options: {
  filterId: REAL_FOLDER_ID,
  previousFilterId?: REAL_FOLDER_ID,
  bridge: ArchivedBridge
}): ArchivedController {
  let disposed = false;
  let isReady = false;
  let isRestored = false;
  let dialogList: ArchivedDialogListHandle | undefined;
  const previousFilterId = options.previousFilterId ?? options.bridge.getCurrentFilterId();

  const restore = async() => {
    if(isRestored) return;
    isRestored = true;
    await options.bridge.setActiveFilter(previousFilterId);
  };

  const getSnapshot = (): ArchivedSnapshot => ({
    filterId: options.filterId,
    previousFilterId,
    isReady,
    isRestored
  });

  return {
    getSnapshot,
    async open() {
      dialogList = await options.bridge.createDialogList(options.filterId);
      await options.bridge.setActiveFilter(options.filterId);
      if(disposed) {
        dialogList.destroy();
      }
      isReady = true;
      dialogList.clear();
      return dialogList;
    },
    restore,
    async dispose() {
      if(disposed) return;
      disposed = true;
      await restore();
      dialogList?.destroy();
    }
  };
}
