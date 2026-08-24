import {getResponsiveScreen, RESPONSIVE_BREAKPOINTS} from '@config/responsive';
import {bindActiveWindowListener, getAppWindow} from '@helpers/appWindow';
import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';
import {setFoldersSidebarShown as updateFoldersSidebarWidth} from '@helpers/updateColumnWidths';

const UGRAM_SWIFT_PRESENTATION_CLASS = 'is-ugram-ux-swift';

export function shouldShowFoldersSidebar(hasFoldersSidebar, isSwiftPresentation, isMobile, isLessThanFloatingLeftSidebar) {
  const forceForSwiftDesktop = isSwiftPresentation && !isMobile && !isLessThanFloatingLeftSidebar;
  return (hasFoldersSidebar || forceForSwiftDesktop) && !isLessThanFloatingLeftSidebar;
}

function areSameSnapshot(previous, next) {
  const previousKeys = Object.keys(previous);
  const nextKeys = Object.keys(next);
  return previousKeys.length === nextKeys.length && previousKeys.every((key) => previous[key] === next[key]);
}

function createFieldAccessor(source, key) {
  const accessor = createSnapshotAccessor(source, (snapshot) => snapshot[key]);
  const subscribe = accessor.subscribe;
  accessor.subscribe = (listener) => {
    let previous = accessor();
    return subscribe((next) => {
      if(previous === next) {
        return;
      }

      previous = next;
      listener(next);
    });
  };
  return accessor;
}

export function createFoldersSidebarSource(options = {}) {
  const rootElement = options.rootElement || document.documentElement;
  const body = options.body || document.body;
  const getViewportWidth = options.getViewportWidth || (() => getAppWindow().innerWidth);
  const subscribeViewport = options.subscribeViewport || ((listener) => bindActiveWindowListener((win) => win, 'resize', listener));
  const setFoldersSidebarShown = options.setFoldersSidebarShown || updateFoldersSidebarWidth;
  const createMutationObserver = options.createMutationObserver || ((listener) => new MutationObserver(listener));
  const observable = createObservableSnapshot({}, {equals: areSameSnapshot});

  const getViewportSnapshot = () => {
    const width = getViewportWidth();
    const responsiveScreen = getResponsiveScreen(width);
    return {
      isLessThanFloatingLeftSidebar: width <= RESPONSIVE_BREAKPOINTS.floatingSidebarMax,
      isMobile: responsiveScreen === 'mobile',
      responsiveScreen
    };
  };

  const derive = (snapshot) => ({
    ...snapshot,
    foldersSidebarShown: shouldShowFoldersSidebar(
      snapshot.hasFoldersSidebar,
      snapshot.isSwiftPresentation,
      snapshot.isMobile,
      snapshot.isLessThanFloatingLeftSidebar
    )
  });
  const syncPresentation = (snapshot) => {
    body.classList.toggle('has-folders-sidebar', snapshot.foldersSidebarShown);
    setFoldersSidebarShown(snapshot.foldersSidebarShown);

    const hasHorizontal = (!snapshot.isSidebarCollapsed || snapshot.responsiveScreen === 'mobile') &&
      !snapshot.foldersSidebarShown;
    body.classList.toggle('has-horizontal-folders', snapshot.hasFolders && hasHorizontal);
    body.classList.toggle('has-vertical-folders', snapshot.hasFolders && !hasHorizontal);
  };
  const setSnapshot = (next) => {
    const current = observable.getSnapshot();
    const updated = derive(typeof next === 'function' ? next(current) : next);
    if(areSameSnapshot(current, updated)) {
      return false;
    }

    syncPresentation(updated);
    return observable.setSnapshot(updated);
  };
  const setField = (key, next) => setSnapshot((snapshot) => ({
    ...snapshot,
    [key]: typeof next === 'function' ? next(snapshot[key]) : next
  }));
  const syncViewport = () => setSnapshot((snapshot) => ({
    ...snapshot,
    ...getViewportSnapshot()
  }));
  const syncSwiftPresentation = () => setField(
    'isSwiftPresentation',
    rootElement.classList.contains(UGRAM_SWIFT_PRESENTATION_CLASS)
  );

  const initialSnapshot = derive({
    foldersSidebarShown: false,
    hasFolders: false,
    hasFoldersSidebar: false,
    hasOpenLeftTabs: false,
    isLeftSearchActive: false,
    isSidebarCollapsed: false,
    isSwiftPresentation: rootElement.classList.contains(UGRAM_SWIFT_PRESENTATION_CLASS),
    ...getViewportSnapshot()
  });
  observable.setSnapshot(initialSnapshot);
  syncPresentation(initialSnapshot);

  const unsubscribeViewport = subscribeViewport(syncViewport);
  const mutationObserver = createMutationObserver(syncSwiftPresentation);
  mutationObserver.observe(rootElement, {
    attributes: true,
    attributeFilter: ['class']
  });

  return {
    destroy() {
      unsubscribeViewport();
      mutationObserver.disconnect();
    },
    getSnapshot: observable.getSnapshot,
    setHasFolders: (next) => setField('hasFolders', next),
    setHasFoldersSidebar: (next) => setField('hasFoldersSidebar', next),
    setHasOpenLeftTabs: (next) => setField('hasOpenLeftTabs', next),
    setIsLeftSearchActive: (next) => setField('isLeftSearchActive', next),
    setIsSidebarCollapsed: (next) => setField('isSidebarCollapsed', next),
    subscribe: observable.subscribe
  };
}

const foldersSidebarSource = createFoldersSidebarSource();

function createAccessorPair(key, setter) {
  return [createFieldAccessor(foldersSidebarSource, key), setter];
}

const hasFoldersSidebar = createAccessorPair('hasFoldersSidebar', foldersSidebarSource.setHasFoldersSidebar);
const foldersSidebarShown = createAccessorPair('foldersSidebarShown');
const hasFolders = createAccessorPair('hasFolders', foldersSidebarSource.setHasFolders);
const isSidebarCollapsed = createAccessorPair('isSidebarCollapsed', foldersSidebarSource.setIsSidebarCollapsed);
const hasOpenLeftTabs = createAccessorPair('hasOpenLeftTabs', foldersSidebarSource.setHasOpenLeftTabs);
const isLeftSearchActive = createAccessorPair('isLeftSearchActive', foldersSidebarSource.setIsLeftSearchActive);

export default function useHasFoldersSidebar() {
  return hasFoldersSidebar;
}

export function useFoldersSidebarShown() {
  return foldersSidebarShown;
}

export function useHasFolders() {
  return hasFolders;
}

export function useIsSidebarCollapsed() {
  return isSidebarCollapsed;
}

export function useHasOpenLeftTabs() {
  return hasOpenLeftTabs;
}

export function useIsLeftSearchActive() {
  return isLeftSearchActive;
}

export {foldersSidebarSource};
