import {render} from 'solid-js/web';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import type SidebarSlider from '@components/slider';
import {StoriesProfileList, profileStoriesButtonMenu} from '@components/stories/profileList';
import rootScope from '@lib/rootScope';
import type {MyStoriesBridge, MyStoriesListHandle, MyStoriesPayload, MyStoriesTabBridge} from '@components/vueTabs/myStoriesModel';

function createProfileList(options: {
  payload: MyStoriesPayload,
  tab: MyStoriesTabBridge,
  onCountChange: (count: number) => void,
  onReady: () => void
}): MyStoriesListHandle {
  const host = document.createElement('div');
  const list = StoriesProfileList({
    peerId: options.payload.chatId?.toPeerId(true) ?? rootScope.myId,
    pinned: !options.payload.isArchive,
    archive: options.payload.isArchive,
    initialAlbumId: options.payload.initialAlbumId,
    scrollable: options.tab.scrollable,
    listenerSetter: options.tab.listenerSetter,
    withSelection: true,
    onCountChange: options.onCountChange,
    onReady: () => {
      options.onReady();
    }
  });
  const dispose = render(() => list.render, host);
  return {
    element: host,
    actions: list.actions,
    selection: list.selection,
    state: list.state,
    setAlbum: list.setAlbum,
    destroy: dispose
  };
}

function createMenu(options: {
  payload: MyStoriesPayload,
  tab: MyStoriesTabBridge,
  list: MyStoriesListHandle,
  onOpenArchive: () => void,
  slider: SidebarSlider
}) {
  const selection = options.list.selection;
  const buttons = [
    ...profileStoriesButtonMenu({
      peerId: rootScope.myId,
      isArchive: options.payload.isArchive,
      slider: options.slider,
      verify: () => true,
      onAlbumCreated: (albumId) => options.list.setAlbum(albumId),
      canEdit: () => options.list.state.canEdit
    }),
    {
      icon: 'select' as Icon,
      text: 'Message.Context.Select' as const,
      onClick: () => selection?.toggleSelection(true, true),
      verify: () => !!selection && !selection.isSelecting
    },
    {
      icon: 'select' as Icon,
      text: 'Message.Context.Selection.Clear' as const,
      onClick: () => selection?.cancelSelection(),
      verify: () => !!selection?.isSelecting
    }
  ];
  if(buttons[0]) buttons[0].onClick = options.onOpenArchive;
  const element = ButtonMenuToggle({
    listenerSetter: options.tab.listenerSetter,
    direction: 'bottom-left',
    buttons
  });
  return {element};
}

export function createMyStoriesLegacyBridge(options: {slider: SidebarSlider}): MyStoriesBridge {
  return {
    createProfileList,
    createMenu: (menuOptions) => createMenu({...menuOptions, slider: options.slider})
  };
}
