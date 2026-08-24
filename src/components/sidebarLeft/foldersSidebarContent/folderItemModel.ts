import type {MyDialogFilter} from '@lib/storages/filters';
import type {TextWithEntities} from '@layer';

export type FolderItemViewModel = {
  id: number,
  filter: MyDialogFilter,
  chatsCount: number | null,
  notifications?: {
    count: number,
    muted: boolean
  },
  icon: Icon,
  iconDocId?: DocId,
  emojiIcon?: string,
  dontAnimate?: boolean,
  name?: string,
  title?: TextWithEntities.textWithEntities
};

export type FolderItemState = {
  selected: boolean,
  hasNotifications: boolean,
  badgeColor: 'gray' | 'primary',
  iconColor: 'primary-color' | 'folders-sidebar-item-color'
};

export type FoldersSidebarState = {
  visible: boolean,
  allNotificationsCount: number,
  selectedFolderId: number,
  folderItems: FolderItemViewModel[],
  hasGradient: boolean,
  isDarkPattern: boolean
};

export function getFolderItemState(
  item: Pick<FolderItemViewModel, 'id' | 'notifications'>,
  selectedFolderId: number
): FolderItemState {
  const selected = item.id === selectedFolderId;
  const hasNotifications = !!item.notifications?.count;

  return {
    selected,
    hasNotifications,
    badgeColor: item.notifications?.muted ? 'gray' : 'primary',
    iconColor: selected ? 'primary-color' : 'folders-sidebar-item-color'
  };
}
