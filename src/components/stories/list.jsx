var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createSignal, For, createEffect, onMount, createMemo, splitProps, on, Show, onCleanup } from 'solid-js';
import Scrollable from '@components/scrollable2';
import { createStoriesViewer } from '@components/stories/viewer';
import styles from '@components/stories/list.module.scss';
import mediaSizes from '@helpers/mediaSizes';
import rootScope from '@lib/rootScope';
import { fastSmoothScrollToStart } from '@helpers/fastSmoothScroll';
import cancelEvent from '@helpers/dom/cancelEvent';
import { AvatarNew } from '@components/avatarNew';
import I18n, { i18n } from '@lib/langPack';
import createContextMenu from '@helpers/dom/createContextMenu';
import findUpClassName from '@helpers/dom/findUpClassName';
import { StoriesProvider, useStories } from '@components/stories/store';
import appImManager from '@lib/appImManager';
import appSidebarLeft from '@components/sidebarLeft';
import { AppMyStoriesTab } from '@components/solidJsTabs/tabs';
import { toastNew } from '@components/toast';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import { ChatType } from '@components/chat/chatType';
import { subscribeOn } from '@helpers/solid/subscribeOn';
import { useCollapsable } from '@hooks/useCollapsable';
import createMiddleware from '@helpers/solid/createMiddleware';
import ListenerSetter from '@helpers/listenerSetter';
import { PeerTitleTsx } from '@components/peerTitleTsx';
import showStoriesStealthModePopup from '@components/popups/storiesStealthMode';
const TEST_COUNT = 0;
const ITEM_MARGIN = 0;
const ITEM_WIDTH = 74 + ITEM_MARGIN * 2;
const ITEM_AVATAR_SIZE = 54;
const STACKED_LENGTH = 3;
const SMALL_SIDEBAR_WIDTH = 348;
function _StoriesList(props) {
    var _a;
    const [stories, actions] = useStories();
    const [viewerPeer, setViewerPeer] = createSignal();
    const [containerRect, setContainerRect] = createSignal();
    const [hasTransition, setHasTransition] = createSignal(true); // to make it smooth when resizing the left sidebar
    const maxStackedItems = createMemo(() => { var _a; return ((_a = containerRect()) === null || _a === void 0 ? void 0 : _a.width) > SMALL_SIDEBAR_WIDTH ? STACKED_LENGTH : 1; });
    const peers = createMemo(() => {
        const peers = stories.peers;
        if (TEST_COUNT) {
            return peers.slice(0, TEST_COUNT);
        }
        return peers;
    });
    let toRect, fromRect;
    const myIndex = createMemo(() => peers().findIndex((peer) => peer.peerId === rootScope.myId));
    const spaceEvenly = createMemo(() => {
        const rect = containerRect();
        if (rect && rect.width > (peers().length * ITEM_WIDTH)) {
            return (rect.width - (peers().length * ITEM_WIDTH)) / (peers().length + 1);
        }
        return 0;
    });
    const items = new WeakMap();
    const itemsTarget = new WeakMap();
    const onContainerClick = (e) => {
        var _a;
        unfold(e);
        (_a = props.onExpand) === null || _a === void 0 ? void 0 : _a.call(props);
    };
    createEffect(() => {
        const peer = viewerPeer();
        if (!peer) {
            return;
        }
        const onExit = () => {
            setViewerPeer(undefined);
        };
        const target = createMemo(() => {
            const item = items.get(stories.peer);
            return item === null || item === void 0 ? void 0 : item.querySelector('.avatar');
        });
        createStoriesViewer({ onExit, target });
    });
    const onItemClick = (peer, e) => {
        if (progress() !== STATE_UNFOLDED && e) {
            return onContainerClick(e);
        }
        actions.resetIndexes();
        actions.set({ peer });
        setViewerPeer(peer);
    };
    const foldedLength = createMemo(() => Math.min(maxStackedItems(), peers().length - (myIndex() !== -1 ? 1 : 0)));
    const indexes = createMemo(() => {
        return {
            min: myIndex() === 0 && peers().length > 1 ? 1 : 0,
            max: myIndex() === 0 ? foldedLength() : foldedLength() - 1
        };
    });
    const isItemOut = (index, _indexes = indexes()) => {
        const { min: minIndex, max: maxIndex } = _indexes;
        return index < minIndex || index > maxIndex;
    };
    const Item = (peer, idx) => {
        var _a;
        const onClick = onItemClick.bind(null, peer);
        const calculateMovement = createMemo(() => {
            const rect = containerRect();
            const value = progress();
            const index = idx();
            const marginEvenly = spaceEvenly();
            const containerPadding = marginEvenly ? 0 : CONTAINER_PADDING;
            const _indexes = indexes();
            const isOut = isItemOut(index, _indexes);
            const fromLeft = fromRect.left + containerPadding;
            const left = fromLeft + index * ITEM_WIDTH + marginEvenly * (index + 1);
            const realLeft = rect.left + containerPadding + index * ITEM_WIDTH + marginEvenly * (index + 1);
            if (realLeft > rect.right) {
                return;
            }
            const cssProperties = {};
            if (isOut) {
                cssProperties['z-index'] = 100 - index;
            }
            else {
                cssProperties['z-index'] = 100 + foldedLength() + 1 - index;
            }
            // if(myIndex() === 0 && index !== 0) {
            //   index -= 1;
            // }
            const desiredX = toRect.right + (props.offsetX || 0);
            const indexOffsetX = isOut ? 0 : (_indexes.max - index) * 16;
            let distanceX = desiredX - left + 5 - indexOffsetX;
            let _scale;
            if (isOut) {
                cssProperties['transform-origin'] = 'center 43.75%';
                distanceX += 8 * (index < _indexes.min ? 1 : -1);
                _scale = 0.2;
            }
            else {
                _scale = 26.67 / 48;
            }
            const translateX = distanceX * value;
            const translate = `translateX(calc(var(--stories-additional-offset, 0px) * ${value} + ${translateX * (I18n.getIsRTL() ? -1 : 1)}px))`;
            const scaleValue = 1 - (value * (1 - _scale));
            const scale = `scale(${scaleValue})`;
            cssProperties.transform = `${translate} ${scale}`;
            return {
                isOut,
                isLastIn: !isOut && index === _indexes.max,
                cssProperties
            };
        });
        const avatar = AvatarNew({
            peerId: peer.peerId,
            size: ITEM_AVATAR_SIZE,
            props: {
                onClick
            },
            isDialog: false,
            withStories: true,
            isStoryFolded: shouldStoriesSegmentsBeFolded
        });
        const isMyStory = peer.peerId === rootScope.myId;
        const ret = (<div ref={(el) => (items.set(peer, el), itemsTarget.set(el, peer))} class={styles.ListItem} classList={{
                [styles.isRead]: !isMyStory && peer.maxReadId && peer.maxReadId >= peer.stories[peer.stories.length - 1].id,
                [styles.isMasked]: (() => {
                    const movement = calculateMovement();
                    return movement && !movement.isOut && !movement.isLastIn;
                })()
            }} onClick={onClick} style={Object.assign(Object.assign({}, (_a = calculateMovement()) === null || _a === void 0 ? void 0 : _a.cssProperties), { transition: hasTransition() ? undefined : 'none' })}>
        {avatar.element}
        <div class={styles.ListItemName}>
          {isMyStory ? i18n('MyStory') : <PeerTitleTsx peerId={peer.peerId} onlyFirstName/>}
        </div>
      </div>);
        return (<Show when={/* isTransition() ||  */calculateMovement() || !folded()}>
        {ret}
      </Show>);
    };
    const MOVE_Y = -69, CONTAINER_PADDING = 6, CONTAINER_HEIGHT = 92;
    let scrolling = false;
    const calculateMovement = () => {
        const value = progress();
        const scrollableX = !scrolling && getMenuScrollable();
        if (scrollableX === null || scrollableX === void 0 ? void 0 : scrollableX.scrollLeft) {
            scrolling = true;
            fastSmoothScrollToStart(scrollableX, 'x').then(() => {
                scrolling = false;
            });
        }
        const translateY = value * MOVE_Y;
        const translate = `translateY(${translateY}px)`;
        props.setScrolledOn.style.setProperty('--stories-scrolled', (value * CONTAINER_HEIGHT) + 'px');
        return {
            // 'height': `${containerHeight - (containerHeight * value)}px`,
            'transform': translate,
            '--progress': value
            // '--scale': 1 - (value * (1 - 0.625))
        };
    };
    // * fold when stories disappear
    createEffect(on(() => peers().length, (length) => {
        if (!length) {
            fold();
        }
    }, { defer: true }));
    const getMenuScrollable = () => container.firstElementChild;
    // * lock horizontal scroll when folded
    createEffect(() => {
        if (folded() || isTransition()) {
            const onWheel = cancelEvent;
            const scrollableX = getMenuScrollable();
            subscribeOn(scrollableX)('wheel', onWheel, { capture: true });
        }
    });
    createEffect(() => {
        if (isTransition()) {
            return;
        }
        actions.toggleSorting('list', !folded());
    });
    const onResize = () => {
        toRect = props.foldInto.getBoundingClientRect();
        fromRect = props.foldInto.parentElement.getBoundingClientRect();
        setContainerRect(props.foldInto.parentElement.parentElement.getBoundingClientRect());
    };
    subscribeOn(mediaSizes)('resize', onResize);
    onResize();
    (_a = props.resizeCallback) === null || _a === void 0 ? void 0 : _a.call(props, onResize);
    let container;
    onMount(() => {
        const listenerSetter = new ListenerSetter();
        let timeoutId;
        listenerSetter.add(rootScope)('resizing_left_sidebar', () => {
            onResize();
            window.clearTimeout(timeoutId);
            setHasTransition(false);
            timeoutId = self.setTimeout(() => {
                setHasTransition(true);
            }, 100);
        });
        onCleanup(() => {
            listenerSetter.removeAll();
        });
    });
    const { folded, unfold, fold, isTransition, progress, STATE_UNFOLDED } = useCollapsable({
        scrollable: props.getScrollable,
        container: () => container,
        listenWheelOn: props.listenWheelOn,
        shouldIgnore: () => !peers().length,
        disableHoverWhenFolded: true
    });
    // * declared before `r`: creating it maps `peers()` through `Item` right away, so a list
    // * that already has its peers (a provider constructed with them) would read this memo
    // * before initialization
    const shouldStoriesSegmentsBeFolded = createMemo(() => progress() !== STATE_UNFOLDED);
    const r = (<div ref={container} class={styles.ListContainer} style={calculateMovement()}>
      <Scrollable axis="x">
        <div class={styles.List} classList={{
            [styles['space-evenly']]: !!spaceEvenly()
        }}>
          <For each={peers()}>{Item}</For>
        </div>
      </Scrollable>
    </div>);
    onMount(() => {
        const toggleMute = (mute) => __awaiter(this, void 0, void 0, function* () {
            rootScope.managers.appNotificationsManager.toggleStoriesMute(peer.peerId, mute);
            toastNew({
                langPackKey: mute ? 'NotificationsStoryMutedHint' : 'NotificationsStoryUnmutedHint',
                langPackArguments: [yield wrapPeerTitle({ peerId: peer.peerId })]
            });
        });
        const toggleHidden = (hidden) => __awaiter(this, void 0, void 0, function* () {
            rootScope.managers.appStoriesManager.toggleStoriesHidden(peer.peerId, hidden);
            toastNew({
                langPackKey: hidden ? 'StoriesMovedToContacts' : 'StoriesMovedToDialogs',
                langPackArguments: [yield wrapPeerTitle({ peerId: peer.peerId })]
            });
        });
        let peer, isSelf;
        createContextMenu({
            buttons: [{
                    icon: 'stories',
                    text: 'SavedStories',
                    onClick: () => {
                        appSidebarLeft.createTab(AppMyStoriesTab).open(AppMyStoriesTab.getInitArgs());
                    },
                    verify: () => isSelf
                }, {
                    icon: 'archive',
                    text: 'ArchivedStories',
                    onClick: () => {
                        appSidebarLeft.createTab(AppMyStoriesTab).open(Object.assign(Object.assign({}, AppMyStoriesTab.getInitArgs()), { isArchive: true }));
                    },
                    verify: () => isSelf
                }, {
                    icon: 'message',
                    text: 'SendMessage',
                    onClick: () => {
                        appImManager.setInnerPeer({
                            peerId: peer.peerId,
                            type: ChatType.Chat
                        });
                    },
                    verify: () => !isSelf && peer.peerId.isUser()
                }, {
                    icon: 'channel',
                    text: 'OpenChannel2',
                    onClick: () => {
                        appImManager.setInnerPeer({
                            peerId: peer.peerId,
                            type: ChatType.Chat
                        });
                    },
                    verify: () => !peer.peerId.isUser()
                }, {
                    icon: 'mute',
                    text: 'NotificationsStoryMute2',
                    onClick: () => toggleMute(true),
                    verify: () => !isSelf && rootScope.managers.appNotificationsManager.isPeerStoriesMuted(peer.peerId).then((isMuted) => !isMuted),
                    multiline: true
                }, {
                    icon: 'unmute',
                    text: 'NotificationsStoryUnmute2',
                    onClick: () => toggleMute(false),
                    verify: () => !isSelf && rootScope.managers.appNotificationsManager.isPeerStoriesMuted(peer.peerId),
                    multiline: true
                }, {
                    icon: 'eyecross_outline',
                    text: 'Stories.StealthMode.View',
                    onClick: () => {
                        const { peerId } = peer;
                        showStoriesStealthModePopup({
                            onActivate: () => {
                                const peer = peers().find((p) => p.peerId === peerId);
                                if (!peer) {
                                    return;
                                }
                                onItemClick(peer);
                            }
                        });
                    }
                }, {
                    icon: 'archive',
                    text: 'ArchivePeerStories',
                    onClick: () => toggleHidden(true),
                    verify: () => !isSelf && !props.archive
                }, {
                    icon: 'unarchive',
                    text: 'UnarchiveStories',
                    onClick: () => toggleHidden(false),
                    verify: () => !isSelf && !!props.archive
                }],
            listenTo: container,
            middleware: createMiddleware().get(),
            findElement: (e) => {
                return !folded() && findUpClassName(e.target, styles.ListItem);
            },
            onOpen: (e, target) => {
                peer = itemsTarget.get(target);
                isSelf = peer.peerId === rootScope.myId;
            },
            onClose: () => {
                peer = undefined;
            }
        });
    });
    return (<>
      {stories.ready && r}
    </>);
}
export default function StoriesList(props) {
    const [, rest] = splitProps(props, ['foldInto', 'getScrollable', 'listenWheelOn', 'setScrolledOn', 'offsetX', 'resizeCallback']);
    // return <_StoriesList />;
    return (<StoriesProvider {...rest}>
      <_StoriesList {...props}/>
    </StoriesProvider>);
}
