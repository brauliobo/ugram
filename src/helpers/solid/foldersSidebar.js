// Compatibility re-export for callers that still use the historical helper
// path. The accessors themselves are framework-neutral observable contracts
// owned by the folders-sidebar store.
export {
  default,
  useFoldersSidebarShown,
  useHasFolders,
  useHasOpenLeftTabs,
  useIsLeftSearchActive,
  useIsSidebarCollapsed,
  foldersSidebarSource
} from '@stores/foldersSidebar';
