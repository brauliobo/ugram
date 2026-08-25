import {getResponsiveScreen} from '@config/responsive';

export const SHELL_GEOMETRY = Object.freeze({
  outerInset: 8,
  paneGap: 8,
  paneRadius: 16,
  paneBorder: 1,
  folderRailWidth: 72,
  folderItemHeight: 64,
  collapsedListWidth: 80,
  listDefaultWidth: 360,
  listMinWidth: 300,
  listMaxWidth: 480,
  conversationMinWidth: 380,
  toolbarHeight: 50,
  searchHeight: 36,
  touchSearchHeight: 44,
  bottomBarHeight: 50,
  composerHeight: 50,
  touchComposerHeight: 52,
  controlInset: 10,
  controlSize: 44,
  folderItemGap: 8,
  folderItemPaddingBlockStart: 8,
  folderItemPaddingBlockEnd: 4,
  folderIconSize: 32,
  folderLabelSize: 10,
  folderLabelLeading: 12,
  folderMenuIconSize: 24
});

export function getShellScreen(width) {
  return getResponsiveScreen(width);
}

export function clampShellListWidth(width) {
  return Math.max(SHELL_GEOMETRY.listMinWidth, Math.min(width, SHELL_GEOMETRY.listMaxWidth));
}

export function getShellCssVariables() {
  const integratedTitlebarHeight = `${SHELL_GEOMETRY.toolbarHeight}px`;

  return {
    '--ugram-ux-shell-bottom-bar-height': `${SHELL_GEOMETRY.bottomBarHeight}px`,
    '--ugram-ux-shell-composer-height': `${SHELL_GEOMETRY.composerHeight}px`,
    '--ugram-ux-shell-conversation-min-width': `${SHELL_GEOMETRY.conversationMinWidth}px`,
    '--ugram-ux-shell-control-inset': `${SHELL_GEOMETRY.controlInset}px`,
    '--ugram-ux-shell-control-size': `${SHELL_GEOMETRY.controlSize}px`,
    '--ugram-ux-shell-divider-size': `${SHELL_GEOMETRY.paneBorder}px`,
    '--ugram-ux-shell-folder-rail-width': `${SHELL_GEOMETRY.folderRailWidth}px`,
    '--ugram-ux-shell-folder-item-height': `${SHELL_GEOMETRY.folderItemHeight}px`,
    '--ugram-ux-shell-folder-item-gap': `${SHELL_GEOMETRY.folderItemGap}px`,
    '--ugram-ux-shell-folder-item-padding-block-start': `${SHELL_GEOMETRY.folderItemPaddingBlockStart}px`,
    '--ugram-ux-shell-folder-item-padding-block-end': `${SHELL_GEOMETRY.folderItemPaddingBlockEnd}px`,
    '--ugram-ux-shell-folder-icon-size': `${SHELL_GEOMETRY.folderIconSize}px`,
    '--ugram-ux-shell-folder-label-size': `${SHELL_GEOMETRY.folderLabelSize}px`,
    '--ugram-ux-shell-folder-label-leading': `${SHELL_GEOMETRY.folderLabelLeading}px`,
    '--ugram-ux-shell-folder-menu-icon-size': `${SHELL_GEOMETRY.folderMenuIconSize}px`,
    '--ugram-ux-shell-list-default-width': `${SHELL_GEOMETRY.listDefaultWidth}px`,
    '--ugram-ux-shell-list-max-width': `${SHELL_GEOMETRY.listMaxWidth}px`,
    '--ugram-ux-shell-list-min-width': `${SHELL_GEOMETRY.listMinWidth}px`,
    '--ugram-ux-shell-outer-inset': `${SHELL_GEOMETRY.outerInset}px`,
    '--ugram-ux-shell-pane-gap': `${SHELL_GEOMETRY.paneGap}px`,
    '--ugram-ux-shell-pane-radius': `${SHELL_GEOMETRY.paneRadius}px`,
    '--ugram-ux-shell-search-height': `${SHELL_GEOMETRY.searchHeight}px`,
    '--ugram-ux-shell-titlebar-height': integratedTitlebarHeight,
    '--ugram-ux-shell-toolbar-height': integratedTitlebarHeight,
    '--ugram-ux-shell-touch-composer-height': `${SHELL_GEOMETRY.touchComposerHeight}px`,
    '--ugram-ux-shell-touch-search-height': `${SHELL_GEOMETRY.touchSearchHeight}px`
  };
}
