import {createRoot, createSignal} from 'solid-js';
import useHasFoldersSidebarSource, {
  useFoldersSidebarShown as useFoldersSidebarShownSource,
  useHasFolders as useHasFoldersSource,
  useHasOpenLeftTabs as useHasOpenLeftTabsSource,
  useIsLeftSearchActive as useIsLeftSearchActiveSource,
  useIsSidebarCollapsed as useIsSidebarCollapsedSource
} from '@stores/foldersSidebar';

function createSolidAccessorPair(useSource) {
  const [source, setSource] = useSource();
  return createRoot(() => {
    const [value, setValue] = createSignal(source());
    source.subscribe(setValue);
    return [value, setSource];
  });
}

const hasFoldersSidebar = createSolidAccessorPair(useHasFoldersSidebarSource);
const foldersSidebarShown = createSolidAccessorPair(useFoldersSidebarShownSource);
const hasFolders = createSolidAccessorPair(useHasFoldersSource);
const isSidebarCollapsed = createSolidAccessorPair(useIsSidebarCollapsedSource);
const hasOpenLeftTabs = createSolidAccessorPair(useHasOpenLeftTabsSource);
const isLeftSearchActive = createSolidAccessorPair(useIsLeftSearchActiveSource);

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
