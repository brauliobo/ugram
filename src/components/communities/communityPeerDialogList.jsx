import CommunityAvatar from '@components/communities/communityAvatar';
import { getCommunityPeerSubtitle } from '@components/communities/communityPeerStatus';
import { AvatarNewTsx } from '@components/avatarNew';
import createContextMenu from '@helpers/dom/createContextMenu';
import appDialogsManager from '@lib/appDialogsManager';
import createCommunityDialogElement from '@components/autonomousDialogList/createCommunityDialogElement';
import { i18n } from '@lib/langPack';
import { useCommunityFulls } from '@stores/communities';
import { usePeer } from '@stores/peers';
import { createEffect, createRoot, createSignal, onCleanup, Show } from 'solid-js';
import { insert, render } from 'solid-js/web';
import styles from '@components/communities/communityPeerDialogList.module.scss';
import sharedStyles from '@components/communities/communityShared.module.scss';
function getClassTokens(value) {
    return (value === null || value === void 0 ? void 0 : value.split(/\s+/).filter(Boolean)) || [];
}
export default function CommunityPeerDialogList(props) {
    var _a;
    const list = appDialogsManager.createChatList();
    const records = new Map();
    const rightActionRows = new Map();
    let rightResizeObserver;
    let listClassTokens = [];
    const syncRightActionWidth = (right) => {
        const element = rightActionRows.get(right);
        if (!element) {
            return;
        }
        element.style.setProperty('--community-peer-dialog-action-width', `${right.getBoundingClientRect().width}px`);
    };
    const getRightResizeObserver = () => {
        if (!rightResizeObserver && window.ResizeObserver) {
            const ResizeObserverConstructor = window.ResizeObserver;
            rightResizeObserver = new ResizeObserverConstructor((entries) => {
                for (const entry of entries) {
                    syncRightActionWidth(entry.target);
                }
            });
        }
        return rightResizeObserver;
    };
    const observeRightAction = (right, element) => {
        var _a;
        if (rightActionRows.get(right) !== element) {
            rightActionRows.set(right, element);
            (_a = getRightResizeObserver()) === null || _a === void 0 ? void 0 : _a.observe(right);
        }
        queueMicrotask(() => syncRightActionWidth(right));
    };
    const unobserveRightAction = (right, element) => {
        if (rightActionRows.get(right) === element) {
            rightResizeObserver === null || rightResizeObserver === void 0 ? void 0 : rightResizeObserver.unobserve(right);
            rightActionRows.delete(right);
        }
        element.style.removeProperty('--community-peer-dialog-action-width');
    };
    const onListClick = (event) => {
        var _a, _b, _c, _d;
        if (event.button !== 0 ||
            !props.onClick ||
            ((_b = (_a = event.target).closest) === null || _b === void 0 ? void 0 : _b.call(_a, '[data-dialog-list-action]'))) {
            return;
        }
        const element = (_d = (_c = event.target).closest) === null || _d === void 0 ? void 0 : _d.call(_c, '[data-community-peer-dialog]');
        if (!element || element.parentElement !== list) {
            return;
        }
        const record = records.get(element.dataset.peerId.toPeerId());
        if (record) {
            props.onClick(record.getItem(), event);
        }
    };
    list.addEventListener('click', onListClick, { capture: true });
    appDialogsManager.setListClickListener({
        list,
        onFound: () => false,
        withContext: props.withDialogContextMenu
    });
    (_a = props.listRef) === null || _a === void 0 ? void 0 : _a.call(props, list);
    createEffect(() => {
        const nextTokens = getClassTokens(props.class);
        for (const token of listClassTokens) {
            if (!nextTokens.includes(token)) {
                list.classList.remove(token);
            }
        }
        for (const token of nextTokens) {
            list.classList.add(token);
        }
        listClassTokens = nextTokens;
    });
    const createDialogRecord = (peerId, initialItem) => {
        let record;
        const dispose = createRoot((disposeRoot) => {
            var _a, _b;
            const [item, setItem] = createSignal(initialItem);
            const initialCommunity = (_a = props.getCommunity) === null || _a === void 0 ? void 0 : _a.call(props, initialItem);
            const peer = usePeer(() => peerId);
            const dialogElement = initialCommunity ?
                appDialogsManager.addDialogNew({
                    peerId,
                    container: false,
                    autonomous: true,
                    rippleEnabled: true,
                    avatarSize: 'abitbigger',
                    meAsSaved: false,
                    fromName: initialCommunity.title,
                    noIcons: true,
                    wrapOptions: {
                        middleware: props.middleware
                    }
                }) :
                createCommunityDialogElement(appDialogsManager, peerId, { middleware: props.middleware }, {
                    avatarSize: props.avatarSize,
                    dontSetActive: true
                }, false);
            const { dom } = dialogElement;
            const element = dom.listEl;
            element.dataset.communityPeerDialog = 'true';
            const activateFromKeyboard = (event) => {
                var _a;
                const MouseEventConstructor = ((_a = element.ownerDocument.defaultView) === null || _a === void 0 ? void 0 : _a.MouseEvent) || MouseEvent;
                element.dispatchEvent(new MouseEventConstructor('click', {
                    bubbles: true,
                    cancelable: true,
                    button: 0,
                    ctrlKey: event.ctrlKey,
                    metaKey: event.metaKey,
                    shiftKey: event.shiftKey
                }));
            };
            const onKeyDown = (event) => {
                if (event.target !== element ||
                    !props.onClick ||
                    event.key !== 'Enter' && event.key !== ' ') {
                    return;
                }
                event.preventDefault();
                if (event.key === 'Enter' && !event.repeat) {
                    activateFromKeyboard(event);
                }
            };
            element.addEventListener('keydown', onKeyDown);
            const onKeyUp = (event) => {
                if (event.target !== element ||
                    !props.onClick ||
                    event.key !== ' ') {
                    return;
                }
                event.preventDefault();
                activateFromKeyboard(event);
            };
            element.addEventListener('keyup', onKeyUp);
            createEffect(() => {
                const clickable = !!props.onClick;
                if (clickable) {
                    element.setAttribute('role', 'button');
                    element.tabIndex = 0;
                }
                else {
                    element.removeAttribute('role');
                    element.removeAttribute('tabindex');
                }
            });
            let itemDatasetKeys = [];
            createEffect(() => {
                var _a;
                const next = ((_a = props.getDataset) === null || _a === void 0 ? void 0 : _a.call(props, item())) || {};
                for (const key of itemDatasetKeys) {
                    if (!(key in next)) {
                        delete element.dataset[key];
                    }
                }
                for (const [key, value] of Object.entries(next)) {
                    element.dataset[key] = value;
                }
                itemDatasetKeys = Object.keys(next);
            });
            let itemClassTokens = [];
            createEffect(() => {
                var _a;
                const nextTokens = getClassTokens((_a = props.getClass) === null || _a === void 0 ? void 0 : _a.call(props, item()));
                for (const token of itemClassTokens) {
                    if (!nextTokens.includes(token)) {
                        element.classList.remove(token);
                    }
                }
                for (const token of nextTokens) {
                    element.classList.add(token);
                }
                itemClassTokens = nextTokens;
            });
            const disposeSubtitle = render(() => (<>
            {props.getSubtitle ?
                    props.getSubtitle(item()) :
                    getCommunityPeerSubtitle(peer())}
          </>), dom.lastMessageSpan);
            onCleanup(disposeSubtitle);
            const titleAccessoryMarker = document.createComment('community-peer-title-accessory');
            dom.titleSpan.after(titleAccessoryMarker);
            insert(dom.titleSpan.parentElement, () => { var _a; return (_a = props.getTitleAccessory) === null || _a === void 0 ? void 0 : _a.call(props, item()); }, titleAccessoryMarker);
            onCleanup(() => {
                let node = dom.titleSpan.nextSibling;
                while (node && node !== titleAccessoryMarker) {
                    const next = node.nextSibling;
                    node.remove();
                    node = next;
                }
                titleAccessoryMarker.remove();
            });
            const right = document.createElement('span');
            dialogElement.titleRight.replaceChildren(right);
            const disposeRight = render(() => { var _a; return <>{(_a = props.getRight) === null || _a === void 0 ? void 0 : _a.call(props, item())}</>; }, right);
            onCleanup(disposeRight);
            onCleanup(() => unobserveRightAction(right, element));
            createEffect(() => {
                var _a;
                const interactive = !!((_a = props.isRightInteractive) === null || _a === void 0 ? void 0 : _a.call(props, item()));
                element.classList.toggle(styles.withRightInteractive, interactive);
                if (interactive) {
                    right.classList.add(styles.rightInteractive);
                    right.dataset.dialogListAction = 'true';
                    element.append(right);
                    observeRightAction(right, element);
                }
                else {
                    unobserveRightAction(right, element);
                    right.classList.remove(styles.rightInteractive);
                    delete right.dataset.dialogListAction;
                    dialogElement.titleRight.append(right);
                }
            });
            if (initialCommunity) {
                dom.titleSpan.replaceChildren();
                const disposeTitle = render(() => { var _a, _b; return <>{((_b = (_a = props.getCommunity) === null || _a === void 0 ? void 0 : _a.call(props, item())) === null || _b === void 0 ? void 0 : _b.title) || ''}</>; }, dom.titleSpan);
                onCleanup(disposeTitle);
            }
            if (props.getAvatarOverlayPeerId || props.getCommunity) {
                const avatar = (_b = dom.avatarEl) === null || _b === void 0 ? void 0 : _b.node;
                const avatarMedia = document.createElement('div');
                avatarMedia.classList.add('row-media', 'row-media-abitbigger', sharedStyles.avatarMedia);
                if (avatar) {
                    avatar.classList.remove('row-media', 'row-media-abitbigger');
                    avatar.classList.add(sharedStyles.peerAvatar);
                    avatar.replaceWith(avatarMedia);
                    avatarMedia.append(avatar);
                }
                else {
                    element.append(avatarMedia);
                }
                dialogElement.media = avatarMedia;
                const communityAvatar = document.createElement('span');
                avatarMedia.append(communityAvatar);
                const disposeCommunityAvatar = render(() => {
                    var _a;
                    return (<Show when={(_a = props.getCommunity) === null || _a === void 0 ? void 0 : _a.call(props, item())}>
            {(community) => (<CommunityAvatar class={sharedStyles.peerAvatar} community={community()} title={community().title} size={42}/>)}
          </Show>);
                }, communityAvatar);
                onCleanup(disposeCommunityAvatar);
                createEffect(() => {
                    var _a;
                    avatar === null || avatar === void 0 ? void 0 : avatar.classList.toggle('hide', !!((_a = props.getCommunity) === null || _a === void 0 ? void 0 : _a.call(props, item())));
                });
                const avatarOverlay = document.createElement('span');
                avatarMedia.append(avatarOverlay);
                const disposeAvatarOverlay = render(() => {
                    var _a;
                    return (<Show when={(_a = props.getAvatarOverlayPeerId) === null || _a === void 0 ? void 0 : _a.call(props, item())}>
            {(overlayPeerId) => (<AvatarNewTsx class={sharedStyles.peerAvatarOverlay} peerId={overlayPeerId()} size={18}/>)}
          </Show>);
                }, avatarOverlay);
                onCleanup(disposeAvatarOverlay);
            }
            createEffect(() => {
                var _a;
                const options = (_a = props.getContextMenu) === null || _a === void 0 ? void 0 : _a.call(props, item());
                if (!options) {
                    return;
                }
                const { destroy } = createContextMenu(Object.assign(Object.assign({}, options), { listenTo: element }));
                onCleanup(destroy);
            });
            onCleanup(() => {
                element.removeEventListener('keydown', onKeyDown);
                element.removeEventListener('keyup', onKeyUp);
                dialogElement.remove();
            });
            record = {
                dialogElement,
                dispose: disposeRoot,
                getItem: item,
                setItem
            };
            return disposeRoot;
        });
        record.dispose = dispose;
        return record;
    };
    createEffect(() => {
        const nextPeerIds = [];
        const nextItems = new Map();
        for (const item of props.items) {
            const peerId = props.getPeerId(item);
            if (!nextItems.has(peerId)) {
                nextPeerIds.push(peerId);
            }
            nextItems.set(peerId, item);
        }
        for (const [peerId, record] of records) {
            if (nextItems.has(peerId)) {
                continue;
            }
            records.delete(peerId);
            record.dispose();
        }
        for (const peerId of nextPeerIds) {
            const item = nextItems.get(peerId);
            let record = records.get(peerId);
            if (record) {
                record.setItem(item);
            }
            else {
                record = createDialogRecord(peerId, item);
                records.set(peerId, record);
            }
            list.append(record.dialogElement.dom.listEl);
        }
    });
    onCleanup(() => {
        list.removeEventListener('click', onListClick, { capture: true });
        for (const record of records.values()) {
            record.dispose();
        }
        records.clear();
        rightResizeObserver === null || rightResizeObserver === void 0 ? void 0 : rightResizeObserver.disconnect();
        rightActionRows.clear();
    });
    return list;
}
export function CommunityDialogList(props) {
    const communityFulls = useCommunityFulls();
    return (<CommunityPeerDialogList items={props.communities} middleware={props.middleware} getPeerId={(community) => community.id.toPeerId(true)} getCommunity={(community) => community} getSubtitle={(community) => {
            const full = communityFulls[community.id.toChatId()];
            return full ?
                i18n('Community.ChatsCount', [full.linked_peers.length]) :
                i18n('Community.Title');
        }} onClick={props.onClick} getContextMenu={props.getContextMenu} class={props.class}/>);
}
