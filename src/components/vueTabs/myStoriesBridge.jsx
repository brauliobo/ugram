import { render } from 'solid-js/web';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import { StoriesProfileList, profileStoriesButtonMenu } from '@components/stories/profileList';
import rootScope from '@lib/rootScope';
function createProfileList(options) {
    var _a, _b;
    const host = document.createElement('div');
    const list = StoriesProfileList({
        peerId: (_b = (_a = options.payload.chatId) === null || _a === void 0 ? void 0 : _a.toPeerId(true)) !== null && _b !== void 0 ? _b : rootScope.myId,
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
function createMenu(options) {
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
            icon: 'select',
            text: 'Message.Context.Select',
            onClick: () => selection === null || selection === void 0 ? void 0 : selection.toggleSelection(true, true),
            verify: () => !!selection && !selection.isSelecting
        },
        {
            icon: 'select',
            text: 'Message.Context.Selection.Clear',
            onClick: () => selection === null || selection === void 0 ? void 0 : selection.cancelSelection(),
            verify: () => !!(selection === null || selection === void 0 ? void 0 : selection.isSelecting)
        }
    ];
    if (buttons[0])
        buttons[0].onClick = options.onOpenArchive;
    const element = ButtonMenuToggle({
        listenerSetter: options.tab.listenerSetter,
        direction: 'bottom-left',
        buttons
    });
    return { element };
}
export function createMyStoriesLegacyBridge(options) {
    return {
        createProfileList,
        createMenu: (menuOptions) => createMenu(Object.assign(Object.assign({}, menuOptions), { slider: options.slider }))
    };
}
