var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createEffect, createSignal, For, createMemo, onCleanup, untrack, createReaction, Show, Switch, Match } from 'solid-js';
import { getOverlayRoot } from '@helpers/appWindow';
import { Portal } from 'solid-js/web';
import { createStoriesViewer, createStoriesViewerWithPeer } from '@components/stories/viewer';
import { wrapStoryMedia } from '@components/stories/preview';
import getMediaThumbIfNeeded from '@helpers/getStrippedThumbIfNeeded';
import { StoriesContext, useStories, createStoriesStore } from '@components/stories/store';
import Icon from '@components/icon';
import { ChipTab, ChipTabs } from '@components/chipTabs';
import { i18n } from '@lib/langPack';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import { PreloaderTsx } from '@components/putPreloader';
import fastSmoothScroll from '@helpers/fastSmoothScroll';
import { AnimationList } from '@helpers/solid/animationList';
import { I18nTsx } from '@helpers/solid/i18n';
import ButtonTsx from '@components/buttonTsx';
import { StoriesSelection, toastStoryPinnedToProfile } from './selection';
import { ButtonMenuSync } from '@components/buttonMenu';
import CheckboxField from '@components/checkboxField';
import findUpClassName from '@helpers/dom/findUpClassName';
import { attachContextMenuListener } from '@helpers/dom/attachContextMenuListener';
import contextMenuController from '@helpers/contextMenuController';
import positionMenu from '@helpers/positionMenu';
import rootScope from '@lib/rootScope';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import cancelClickOrNextIfNotClick from '@helpers/dom/cancelClickOrNextIfNotClick';
import { AppMyStoriesTab } from '@components/solidJsTabs/tabs';
import InputField from '@components/inputField';
import confirmationPopup from '@components/confirmationPopup';
import PopupElement from '@components/popups';
import PopupChooseStory from '@components/popups/chooseStoryPopup';
import createSubmenuTrigger from '@components/createSubmenuTrigger';
import showStoriesStealthModePopup from '@components/popups/storiesStealthMode';
import { toastNew } from '@components/toast';
import { IconTsx } from '@components/iconTsx';
import LottieAnimation from '@components/lottieAnimation';
import lottieLoader from '@lib/lottie/lottieLoader';
import { copyTextToClipboard } from '@helpers/clipboard';
import { handleShareStory } from './share';
import wrapPeerTitle from '../wrappers/peerTitle';
const ALL_ALBUMS_ID = -1;
const ADD_ALBUM_ID = -2;
const TEST_ONE = false;
const TEST_TWO = false;
class StoriesContextMenu {
    constructor(attachTo, selection, listenerSetter, state) {
        this.attachTo = attachTo;
        this.selection = selection;
        this.listenerSetter = listenerSetter;
        this.state = state;
        attachContextMenuListener({
            element: attachTo,
            callback: (e) => {
                if (this.init) {
                    this.init();
                    this.init = null;
                }
                let item;
                try {
                    item = findUpClassName(e.target, 'search-super-item');
                }
                catch (e) { }
                if (!item)
                    return;
                if (!('touches' in e))
                    e.preventDefault(); // cross-realm-safe mouse check (Document PiP window)
                if (this.element.classList.contains('active')) {
                    return false;
                }
                if (!('touches' in e))
                    e.cancelBubble = true;
                const r = () => __awaiter(this, void 0, void 0, function* () {
                    this.target = item;
                    this.peerId = item.dataset.peerId.toPeerId();
                    this.mid = +item.dataset.mid;
                    this.isSelected = selection === null || selection === void 0 ? void 0 : selection.isMidSelected(this.peerId, this.mid);
                    this.storyItem = yield rootScope.managers.appStoriesManager.getStoryById(this.peerId, this.mid);
                    const f = yield Promise.all(this.buttons.map((button) => __awaiter(this, void 0, void 0, function* () {
                        const good = button.verify ? !!(yield button.verify()) : true;
                        button.element.classList.toggle('hide', !good);
                        return good;
                    })));
                    if (!f.some((v) => v)) {
                        return;
                    }
                    item.classList.add('menu-open');
                    positionMenu(e, this.element);
                    contextMenuController.openBtnMenu(this.element, () => {
                        item.classList.remove('menu-open');
                    });
                });
                r();
            },
            listenerSetter
        });
    }
    init() {
        const managers = rootScope.managers;
        const getSelectedIds = () => {
            if (this.selection && this.selection.isSelecting) {
                return this.selection.getSelectedStoryIds(this.peerId);
            }
            return [this.storyItem.id];
        };
        const hasRightsOnSelected = (right) => {
            const ids = getSelectedIds();
            return managers.appStoriesManager.hasRightsMany(this.peerId, ids, right);
        };
        this.buttons = [{
                icon: 'archive',
                text: 'Archive',
                onClick: () => managers.appStoriesManager.togglePinned(this.peerId, [this.storyItem.id], false).then(() => toastStoryPinnedToProfile(managers, this.peerId, false)),
                verify: () => { var _a; return !this.state.albumId && ((_a = this.storyItem) === null || _a === void 0 ? void 0 : _a.pFlags.pinned) && managers.appStoriesManager.hasRights(this.peerId, this.storyItem.id, 'pin'); }
            }, {
                icon: 'unarchive',
                text: 'Unarchive',
                onClick: () => managers.appStoriesManager.togglePinned(this.peerId, [this.storyItem.id], true).then(() => toastStoryPinnedToProfile(managers, this.peerId, true)),
                verify: () => !this.state.albumId && this.storyItem && !this.storyItem.pFlags.pinned && managers.appStoriesManager.hasRights(this.peerId, this.storyItem.id, 'pin')
            }, {
                icon: 'pin',
                text: 'ChatList.Context.Pin',
                onClick: () => managers.appStoriesManager.togglePinnedToTop(this.peerId, [this.storyItem.id], true).catch((err) => {
                    if (err.type === 'STORY_ID_TOO_MANY') {
                        toastNew({ langPackKey: 'StoriesPinLimit', langPackArguments: [+err.message] });
                    }
                }),
                verify: () => { var _a; return !this.state.albumId && this.state.pinned && ((_a = this.storyItem) === null || _a === void 0 ? void 0 : _a.pinnedIndex) === undefined && managers.appStoriesManager.hasRights(this.peerId, this.storyItem.id, 'pin'); }
            }, {
                icon: 'unpin',
                text: 'ChatList.Context.Unpin',
                onClick: () => managers.appStoriesManager.togglePinnedToTop(this.peerId, [this.storyItem.id], false),
                verify: () => { var _a; return !this.state.albumId && this.state.pinned && ((_a = this.storyItem) === null || _a === void 0 ? void 0 : _a.pinnedIndex) !== undefined && managers.appStoriesManager.hasRights(this.peerId, this.storyItem.id, 'pin'); }
            }, createSubmenuTrigger({
                options: {
                    icon: 'folder',
                    text: 'Stories.Albums.AddToAlbum',
                    verify: () => { var _a, _b; return !this.state.albumId && !!((_b = (_a = this.state.peer) === null || _a === void 0 ? void 0 : _a.albums) === null || _b === void 0 ? void 0 : _b.length) && hasRightsOnSelected('edit'); }
                },
                createSubmenu: () => __awaiter(this, void 0, void 0, function* () {
                    var _a;
                    const selectedIds = getSelectedIds();
                    const selectedStories = yield managers.appStoriesManager.getStoriesById(this.peerId, selectedIds);
                    const buttons = (_a = this.state.peer) === null || _a === void 0 ? void 0 : _a.albums.map((album) => {
                        const checkboxField = new CheckboxField({
                            checked: selectedStories.every((story) => {
                                var _a;
                                return (story === null || story === void 0 ? void 0 : story._) === 'storyItem' && !!((_a = story.albums) === null || _a === void 0 ? void 0 : _a.includes(album.album_id));
                            })
                        });
                        const span = document.createElement('span');
                        span.classList.add('stories-album-title');
                        span.append(wrapEmojiText(album.title));
                        return {
                            textElement: span,
                            onClick: () => {
                                const wasChecked = checkboxField.checked;
                                checkboxField.checked = !wasChecked;
                                rootScope.managers.appStoriesManager.updateAlbum(this.peerId, album.album_id, {
                                    [wasChecked ? 'deleteStories' : 'addStories']: selectedIds
                                }).catch(() => {
                                    checkboxField.checked = wasChecked;
                                    toastNew({ langPackKey: 'Error.AnError' });
                                });
                            },
                            checkboxField,
                            noCheckboxClickListener: true,
                            keepOpen: true
                        };
                    });
                    return ButtonMenuSync({ buttons, listenerSetter: this.listenerSetter });
                })
            }), {
                icon: 'crossround',
                text: 'Stories.Albums.RemoveFromAlbum',
                onClick: () => {
                    const albumId = this.state.albumId;
                    const storyIds = getSelectedIds();
                    if (this.selection.isSelecting)
                        this.selection.cancelSelection();
                    rootScope.managers.appStoriesManager.updateAlbum(this.peerId, albumId, { deleteStories: storyIds }).then(() => {
                        toastNew({ langPackKey: 'Stories.Albums.Removed', langPackArguments: [storyIds.length] });
                    }).catch(() => {
                        toastNew({ langPackKey: 'Error.AnError' });
                    });
                },
                verify: () => this.state.albumId !== undefined && hasRightsOnSelected('edit')
            }, {
                icon: 'link',
                text: 'CopyLink',
                onClick: () => __awaiter(this, void 0, void 0, function* () {
                    const username = yield rootScope.managers.appPeersManager.getPeerUsername(this.peerId);
                    copyTextToClipboard(`https://t.me/${username}/s/${this.storyItem.id}`);
                    toastNew({ langPackKey: 'LinkCopied' });
                }),
                verify: () => __awaiter(this, void 0, void 0, function* () {
                    const username = yield rootScope.managers.appPeersManager.getPeerUsername(this.peerId);
                    return !!username;
                })
            }, {
                icon: 'forward',
                text: 'ShareFile',
                onClick: () => __awaiter(this, void 0, void 0, function* () {
                    handleShareStory({
                        story: this.storyItem,
                        peerId: this.peerId,
                        onSend: (toPeerId) => __awaiter(this, void 0, void 0, function* () {
                            toastNew({
                                langPackKey: toPeerId === rootScope.myId ? 'StorySharedToSavedMessages' : 'StorySharedTo',
                                langPackArguments: [yield wrapPeerTitle({ peerId: toPeerId })]
                            });
                        })
                    });
                }),
                verify: () => __awaiter(this, void 0, void 0, function* () {
                    const username = yield rootScope.managers.appPeersManager.getPeerUsername(this.peerId);
                    if (!username)
                        return false;
                    const story = this.storyItem;
                    return !!story.pFlags.public && (!story.pFlags.noforwards || !!username);
                })
            }, {
                icon: 'eyecross_outline',
                text: 'Stories.StealthMode.View',
                onClick: () => {
                    const { peerId } = this;
                    const id = this.storyItem.id;
                    showStoriesStealthModePopup({
                        onActivate: () => {
                            createStoriesViewerWithPeer({ peerId, id });
                        }
                    });
                },
                verify: () => this.peerId !== rootScope.myId
            }, {
                icon: 'select',
                text: 'Message.Context.Select',
                onClick: () => this.selection.toggleByElement(this.target),
                verify: () => !!this.selection && !this.isSelected && this.state.canEdit
            }, {
                icon: 'select',
                text: 'Message.Context.Selection.Clear',
                onClick: () => this.selection.cancelSelection(),
                verify: () => !!this.selection && this.isSelected
            }, {
                icon: 'delete',
                className: 'danger',
                text: 'Delete',
                onClick: () => this.selection.onDeleteStoriesClick([this.storyItem.id], this.peerId),
                verify: () => managers.appStoriesManager.hasRights(this.peerId, this.storyItem.id, 'delete')
            }];
        this.element = ButtonMenuSync({ buttons: this.buttons, listenerSetter: this.listenerSetter });
        this.element.classList.add('search-contextmenu', 'contextmenu');
        getOverlayRoot().append(this.element);
        this.buttons.forEach((button) => { var _a; return (_a = button.onOpen) === null || _a === void 0 ? void 0 : _a.call(button); });
    }
}
function openCreateAlbumPopup(peerId) {
    return __awaiter(this, void 0, void 0, function* () {
        const inputField = new InputField({
            maxLength: 64,
            placeholder: 'Stories.Albums.CreatePlaceholder',
            required: true
        });
        try {
            yield confirmationPopup({
                titleLangKey: 'Stories.Albums.CreateTitle',
                inputField,
                button: { langKey: 'Create' }
            });
        }
        catch (e) {
            return;
        }
        const album = yield rootScope.managers.appStoriesManager.createAlbum(peerId, inputField.value);
        return album.album_id;
    });
}
function StoriesAlbums(props) {
    const [stories] = useStories();
    const hasAlbums = () => stories.ready && stories.peer.albums && stories.peer.albums.length > 0;
    const chosenAlbumId = () => stories.albumId === undefined ? ALL_ALBUMS_ID : stories.albumId;
    const handleChange = (value) => {
        var _a;
        const albumId = Number(value);
        if (albumId === ADD_ALBUM_ID) {
            openCreateAlbumPopup(props.peerId).then((albumId) => {
                if (albumId !== undefined)
                    props.onAlbumChange(albumId);
            });
            return false;
        }
        if ((_a = props.selection) === null || _a === void 0 ? void 0 : _a.isSelecting)
            props.selection.cancelSelection();
        props.onAlbumChange(albumId === ALL_ALBUMS_ID ? undefined : albumId);
    };
    return (<Show when={hasAlbums()}>
      <ChipTabs class="search-super-content-stories-albums" value={chosenAlbumId().toString()} onChange={handleChange} view="surface" center needIntersectionObserver contextMenuButtons={(id_) => __awaiter(this, void 0, void 0, function* () {
            var _a;
            const id = Number(id_);
            if (id === ALL_ALBUMS_ID || id === ADD_ALBUM_ID)
                return [];
            const album = (_a = stories.peer.albums) === null || _a === void 0 ? void 0 : _a.find((a) => a.album_id === id);
            if (!album)
                return [];
            return [
                {
                    icon: 'link',
                    text: 'CopyLink',
                    onClick: () => __awaiter(this, void 0, void 0, function* () {
                        const username = yield rootScope.managers.appPeersManager.getPeerUsername(props.peerId);
                        copyTextToClipboard(`https://t.me/${username}/a/${id}`);
                        toastNew({ langPackKey: 'LinkCopied' });
                    }),
                    verify: () => __awaiter(this, void 0, void 0, function* () {
                        const username = yield rootScope.managers.appPeersManager.getPeerUsername(props.peerId);
                        return !!username;
                    })
                },
                {
                    icon: 'add',
                    text: 'Stories.Albums.AddStories',
                    verify: () => stories.canEdit,
                    onClick: () => openAddToAlbumPopup(props.peerId, id)
                },
                {
                    icon: 'edit',
                    text: 'Stories.Albums.Rename',
                    verify: () => stories.canEdit,
                    onClick: () => __awaiter(this, void 0, void 0, function* () {
                        const inputField = new InputField({
                            maxLength: 64,
                            placeholder: 'Stories.Albums.CreatePlaceholder',
                            required: true
                        });
                        inputField.value = album.title;
                        try {
                            yield confirmationPopup({
                                titleLangKey: 'Stories.Albums.RenameTitle',
                                inputField,
                                button: { langKey: 'Edit' }
                            });
                        }
                        catch (e) {
                            return;
                        }
                        if (inputField.value === album.title)
                            return;
                        rootScope.managers.appStoriesManager.updateAlbum(props.peerId, id, { title: inputField.value }).catch(() => {
                            toastNew({ langPackKey: 'Error.AnError' });
                        });
                    })
                },
                {
                    icon: 'delete',
                    text: 'Stories.Albums.Delete',
                    verify: () => stories.canEdit,
                    danger: true,
                    onClick: () => __awaiter(this, void 0, void 0, function* () {
                        try {
                            yield confirmationPopup({
                                titleLangKey: 'Stories.Albums.Delete',
                                descriptionLangKey: 'Stories.Albums.DeleteConfirm',
                                button: { langKey: 'Delete', isDanger: true }
                            });
                        }
                        catch (e) {
                            return;
                        }
                        rootScope.managers.appStoriesManager.deleteAlbum(props.peerId, id).catch(() => {
                            toastNew({ langPackKey: 'Error.AnError' });
                        });
                    })
                }
            ];
        })}>
        <ChipTab value={ALL_ALBUMS_ID.toString()}>
          {i18n('StoryAlbumAll')}
        </ChipTab>
        <For each={stories.peer.albums}>
          {(album) => (<ChipTab class="stories-album-chip" value={album.album_id.toString()}>
              <span class="stories-album-chip-title">
                {wrapEmojiText(album.title)}
              </span>
            </ChipTab>)}
        </For>
        <Show when={stories.canEdit}>
          <ChipTab value={ADD_ALBUM_ID.toString()}>
            <IconTsx icon="add"/>
            <I18nTsx key="Stories.Albums.AddAlbum"/>
          </ChipTab>
        </Show>
      </ChipTabs>
    </Show>);
}
function openAddToAlbumPopup(peerId, albumId) {
    return __awaiter(this, void 0, void 0, function* () {
        const popup = PopupElement.createPopup(PopupChooseStory, { peerId, albumId });
        popup.show();
        const result = yield new Promise((resolve) => {
            popup.addEventListener('finish', resolve);
        });
        if (!result)
            return;
        const { added, removed } = result;
        if (!added.length && !removed.length)
            return;
        rootScope.managers.appStoriesManager.updateAlbum(peerId, albumId, {
            addStories: added.length ? added : undefined,
            deleteStories: removed.length ? removed : undefined
        }).catch(() => {
            toastNew({ langPackKey: 'Error.AnError' });
        });
    });
}
function StoriesGrid(props) {
    var _a;
    const [stories, actions] = useStories();
    const [viewerId, setViewerId] = createSignal();
    const items = new Map();
    createReaction(() => {
        var _a;
        (_a = props.onReady) === null || _a === void 0 ? void 0 : _a.call(props);
    })(() => stories.ready);
    createEffect(() => {
        const id = viewerId();
        if (!id) {
            return;
        }
        const onExit = () => {
            setViewerId(undefined);
        };
        const target = createMemo(() => {
            const storyId = stories.peer.stories[stories.peer.index].id;
            return items.get(storyId);
        });
        untrack(() => {
            const peer = stories.peer;
            const index = peer.stories.findIndex((story) => story.id === id);
            actions.set({ peer, index });
        });
        createStoriesViewer({
            onExit,
            target,
            splitByDays: true
        });
    });
    const Item = (storyItem) => {
        var _a;
        const { container, div, media, thumb } = wrapStoryMedia({
            peerId: stories.peer.peerId,
            storyItem: storyItem,
            forPreview: true,
            noAspecter: true,
            containerProps: {
                // @ts-ignore
                'data-mid': storyItem.id,
                'data-peer-id': stories.peer.peerId,
                'data-timestamp': storyItem.date,
                'class': 'grid-item search-super-item',
                'onClick': () => {
                    setViewerId(storyItem.id);
                }
            },
            childrenClassName: 'grid-item-media',
            noPlayButton: true
        });
        let icon;
        let archiveIcon;
        createEffect(() => {
            const t = thumb();
            const m = media();
            const element = m || t;
            if (!element) {
                return;
            }
            items.set(storyItem.id, element);
            onCleanup(() => {
                items.delete(storyItem.id);
            });
            if (stories.peer.stories.length === 1) {
                const messageMedia = storyItem.media;
                const media = messageMedia.photo || messageMedia.document;
                const gotThumb = getMediaThumbIfNeeded({
                    photo: media,
                    cacheContext: { type: 'x', url: '', downloaded: 0 },
                    useBlur: true,
                    ignoreCache: true,
                    onlyStripped: true
                });
                const thumb = gotThumb.image;
                element.parentElement.prepend(thumb);
                // need img for clone animation to work
                gotThumb.loadPromise.then(() => {
                    const img = document.createElement('img');
                    img.className = thumb.className;
                    img.src = thumb.toDataURL();
                    thumb.replaceWith(img);
                });
                onCleanup(() => {
                    thumb.remove();
                });
            }
            if (element.parentElement && props.pinned && !stories.albumId && storyItem.pinnedIndex !== undefined) {
                icon !== null && icon !== void 0 ? icon : (icon = Icon('pin2', 'grid-item-pin'));
                element.parentElement.append(icon);
            }
            else if (icon) {
                icon.remove();
            }
            if (element.parentElement && props.archive && !storyItem.pFlags.pinned) {
                archiveIcon !== null && archiveIcon !== void 0 ? archiveIcon : (archiveIcon = Icon('hide', 'grid-item-archived'));
                element.parentElement.append(archiveIcon);
            }
            else if (archiveIcon) {
                archiveIcon.remove();
            }
        });
        if ((_a = props.selection) === null || _a === void 0 ? void 0 : _a.isSelecting) {
            props.selection.toggleElementCheckbox(div, true);
        }
        return container;
    };
    const isEmpty = () => { var _a, _b; return ((_b = (_a = stories.peer) === null || _a === void 0 ? void 0 : _a.stories) === null || _b === void 0 ? void 0 : _b.length) === 0; };
    const isLoading = () => !stories.ready || (!stories.loaded && isEmpty());
    const SLIDE_DURATION = 250;
    const SLIDE_EASING = 'cubic-bezier(.4, 0, .2, 1)';
    const [direction, setDirection] = createSignal(0);
    let scrollDiff = 0;
    const slideKeyframes = (_element, removed) => {
        const dir = direction();
        const yOffset = scrollDiff ? ` translateY(${scrollDiff}px)` : '';
        if (removed) {
            // AnimationList reverses these for exit; Y offset compensates scroll change
            return [
                { transform: `translateX(${-dir * 100}%)${yOffset}` },
                { transform: `translateX(0)${yOffset}` }
            ];
        }
        return [{ transform: `translateX(${dir * 100}%)` }, { transform: 'translateX(0)' }];
    };
    const scrollPositions = new Map();
    let wrapperRef;
    const getScrollBase = () => {
        const searchSuper = wrapperRef === null || wrapperRef === void 0 ? void 0 : wrapperRef.closest('.search-super');
        if (!searchSuper)
            return 0;
        // 0 for "my stories" tab
        return searchSuper.offsetTop === 0 ? 0 : searchSuper.offsetTop - 56;
    };
    const setAlbumIdAnimated = (albumId) => {
        var _a, _b, _c, _d;
        const albums = (_a = stories.peer) === null || _a === void 0 ? void 0 : _a.albums;
        const oldIndex = stories.albumId === undefined ? -1 :
            ((_b = albums === null || albums === void 0 ? void 0 : albums.findIndex((a) => a.album_id === stories.albumId)) !== null && _b !== void 0 ? _b : -1);
        const newIndex = albumId === undefined ? -1 :
            ((_c = albums === null || albums === void 0 ? void 0 : albums.findIndex((a) => a.album_id === albumId)) !== null && _c !== void 0 ? _c : -1);
        const dir = newIndex > oldIndex ? 1 : newIndex < oldIndex ? -1 : 0;
        const scrollable = props.scrollable.container;
        const scrollBase = getScrollBase();
        const oldScrollTop = scrollable.scrollTop;
        const oldScroll = oldScrollTop - scrollBase;
        if (oldScroll >= 0) {
            scrollPositions.set(stories.albumId, Math.max(0, oldScroll));
        }
        if (dir)
            setDirection(dir);
        actions.setAlbumId(albumId);
        // restore scroll immediately (before paint) and compensate via keyframes Y offset
        const newScroll = (_d = scrollPositions.get(albumId)) !== null && _d !== void 0 ? _d : 0;
        const targetScrollTop = scrollBase + newScroll;
        if (oldScroll >= 0) {
            scrollDiff = targetScrollTop - oldScrollTop;
            scrollable.scrollTop = targetScrollTop;
        }
        else {
            scrollDiff = 0;
            const searchSuper = wrapperRef === null || wrapperRef === void 0 ? void 0 : wrapperRef.closest('.search-super');
            if (searchSuper) {
                fastSmoothScroll({
                    element: searchSuper,
                    container: scrollable,
                    position: 'center',
                    axis: 'y',
                    getElementPosition: ({ elementPosition }) => {
                        return elementPosition - 24;
                    }
                });
            }
        }
    };
    (_a = props.onSetAlbumAnimated) === null || _a === void 0 ? void 0 : _a.call(props, setAlbumIdAnimated);
    // memo keyed on albumId: creates a new element per album so AnimationList can animate the swap
    const albumContent = createMemo(() => {
        stories.albumId;
        return untrack(() => (<div class="stories-album-content">
        <Switch>
          <Match when={isLoading()}>
            <div class="grid-album-placeholder">
              <PreloaderTsx />
            </div>
          </Match>
          <Match when={isEmpty() && stories.albumId !== undefined}>
            <div class="grid-album-placeholder">
              <LottieAnimation lottieLoader={lottieLoader} name="UtyanStories" class="sticker-container"/>
              <I18nTsx key="Stories.Albums.EmptyTitle" class="title"/>
              <I18nTsx key="Stories.Albums.EmptySubtitle" class="subtitle"/>
              <ButtonTsx class="btn-primary btn-color-primary btn-control" text="Stories.Albums.AddToAlbum" onClick={() => openAddToAlbumPopup(props.peerId, stories.albumId)}/>
            </div>
          </Match>
          <Match when={true}>
            <div class="grid" classList={{ two: stories.peer.stories.length === 2, one: stories.peer.stories.length === 1 }}>
              <For each={stories.peer.stories}>{Item}</For>
            </div>
          </Match>
        </Switch>
      </div>));
    });
    return (<div ref={wrapperRef} class="stories-album-wrapper">
      <AnimationList animationOptions={{ duration: SLIDE_DURATION, easing: SLIDE_EASING }} keyframes={slideKeyframes} mode="replacement">
        {albumContent()}
      </AnimationList>
    </div>);
}
function StoriesSelectionToolbar(props) {
    const content = (<div class="search-super-selection-container">
      <ButtonTsx icon="close" class="search-super-selection-cancel btn-icon" onClick={() => props.selection.cancelSelection()}/>
      <div class="search-super-selection-count">
        <I18nTsx key="StoriesCount" args={[String(props.selection.count())]}/>
      </div>
      <Show when={props.albumId !== undefined}>
        <ButtonTsx icon="crossround" class="search-super-selection-remove btn-icon" onClick={() => {
            const mids = props.selection.selectedMids.get(props.peerId);
            if (mids === null || mids === void 0 ? void 0 : mids.size) {
                const count = mids.size;
                rootScope.managers.appStoriesManager.updateAlbum(props.peerId, props.albumId, { deleteStories: [...mids] }).then(() => {
                    toastNew({ langPackKey: 'Stories.Albums.Removed', langPackArguments: [count] });
                }).catch(() => {
                    toastNew({ langPackKey: 'Error.AnError' });
                });
            }
            props.selection.cancelSelection();
        }}/>
      </Show>
      <Show when={props.pinned && !props.albumId && !props.selection.cantPin()}>
        <ButtonTsx icon="pin" class="search-super-selection-pintotop btn-icon" onClick={() => props.selection.onPinStoriesToTopClick(undefined, true)}/>
      </Show>
      <Show when={!props.selection.cantPin()}>
        <ButtonTsx icon={props.selection.isStoriesArchive ? 'unarchive' : 'archive'} class="search-super-selection-pin btn-icon" onClick={() => props.selection.onPinStoriesClick(undefined, props.selection.isStoriesArchive)}/>
      </Show>
      <Show when={!props.selection.cantDelete()}>
        <ButtonTsx icon="delete" class="search-super-selection-delete btn-icon danger" onClick={() => props.selection.onDeleteStoriesClick()}/>
      </Show>
    </div>);
    if (props.mount) {
        createEffect(() => {
            const selecting = props.selection.selecting();
            props.mount.classList.toggle('is-selecting', selecting);
            props.mount.classList.toggle('backwards', !selecting);
        });
        return <Portal mount={props.mount}>{content}</Portal>;
    }
    return (<div class="search-super-tabs-scrollable menu-horizontal-scrollable sticky is-single" classList={{ 'is-selecting': props.selection.selecting(), 'backwards': !props.selection.selecting() }}>
      {content}
    </div>);
}
export function profileStoriesButtonMenu(props) {
    return [{
            icon: 'archive',
            text: 'MyStories.ShowArchive',
            onClick: () => {
                props.slider.createTab(AppMyStoriesTab).open(Object.assign(Object.assign({}, AppMyStoriesTab.getInitArgs()), { isArchive: true, chatId: props.peerId.isAnyChat() ? props.peerId.toChatId() : undefined }));
            },
            verify: () => {
                var _a, _b;
                return Promise.resolve((_b = (_a = props.canEdit) === null || _a === void 0 ? void 0 : _a.call(props)) !== null && _b !== void 0 ? _b : true).then((canEdit) => (props.verify() &&
                    !props.isArchive &&
                    canEdit));
            }
        }, {
            icon: 'folder',
            text: 'Stories.Albums.CreateAlbum',
            onClick: () => __awaiter(this, void 0, void 0, function* () {
                var _a;
                const albumId = yield openCreateAlbumPopup(props.peerId);
                if (albumId !== undefined)
                    (_a = props.onAlbumCreated) === null || _a === void 0 ? void 0 : _a.call(props, albumId);
            }),
            verify: () => {
                var _a, _b;
                return Promise.resolve((_b = (_a = props.canEdit) === null || _a === void 0 ? void 0 : _a.call(props)) !== null && _b !== void 0 ? _b : true).then((canEdit) => (props.verify() &&
                    !props.isArchive &&
                    canEdit));
            }
        }];
}
export function StoriesProfileList(props) {
    const contextValue = createStoriesStore({
        peerId: props.peerId,
        pinned: props.pinned,
        archive: props.archive,
        initialAlbumId: props.initialAlbumId,
        manualLoad: true,
        onLoad: props.onLoad
    });
    const [state, actions] = contextValue;
    createEffect(() => {
        var _a, _b, _c;
        const count = (_b = (_a = state.peer) === null || _a === void 0 ? void 0 : _a.count) !== null && _b !== void 0 ? _b : 0;
        if (state.albumId === undefined) {
            (_c = props.onCountChange) === null || _c === void 0 ? void 0 : _c.call(props, count);
        }
    });
    const selection = props.withSelection ? new StoriesSelection({
        container: props.scrollable.container,
        managers: rootScope.managers,
        listenerSetter: props.listenerSetter,
        isArchive: props.archive,
        chatId: props.peerId.isAnyChat() ? props.peerId.toChatId() : undefined,
        forPicker: props.forPicker
    }) : undefined;
    let setAlbumAnimated;
    let containerRef;
    const render = (<StoriesContext.Provider value={contextValue}>
      <div ref={containerRef} class="search-super-content-container search-super-content-stories">
        {props.pinned && !props.forPicker && (<StoriesAlbums selection={selection} onAlbumChange={(id) => setAlbumAnimated === null || setAlbumAnimated === void 0 ? void 0 : setAlbumAnimated(id)} peerId={props.peerId}/>)}
        <StoriesGrid scrollable={props.scrollable} onReady={() => {
            var _a;
            new StoriesContextMenu(containerRef, selection, props.listenerSetter, state);
            if (selection) {
                attachClickEvent(containerRef, (e) => {
                    if (selection.isSelecting) {
                        const item = findUpClassName(e.target, 'search-super-item');
                        if (!item)
                            return;
                        cancelClickOrNextIfNotClick(e);
                        selection.toggleByElement(item);
                    }
                }, { capture: true, passive: false, listenerSetter: props.listenerSetter });
            }
            (_a = props.onReady) === null || _a === void 0 ? void 0 : _a.call(props);
        }} peerId={props.peerId} selection={selection} pinned={props.pinned} archive={props.archive} onSetAlbumAnimated={(fn) => setAlbumAnimated = fn}/>
        {selection && !props.forPicker && (<StoriesSelectionToolbar selection={selection} albumId={state.albumId} peerId={props.peerId} pinned={props.pinned} mount={props.selectionMount}/>)}
      </div>
    </StoriesContext.Provider>);
    return {
        render,
        state,
        actions,
        selection,
        setAlbum: (albumId, skipAnimation = false) => {
            if (!skipAnimation) {
                setAlbumAnimated(albumId);
                return;
            }
            actions.setAlbumId(albumId);
        }
    };
}
