export function getAppSidebarRight() {
  return import('@components/sidebarRight').then(({default: sidebar}) => sidebar);
}
