import appDialogsManager, { findDialogListElement } from '@lib/appDialogsManager';
import {useAppSettings} from '@stores/appSettings';
import PopupDeleteDialog from '@components/popups/deleteDialog';
import { i18n } from '@lib/langPack';
import { toastNew } from '@components/toast';
import PopupMute from '@components/popups/mute';
import showLimitPopup from '@components/popups/limit';
import createContextMenu from '@helpers/dom/createContextMenu';
import PopupElement from '@components/popups';
import showChatPreviewPopup, { chatPreviewAnchorFromDialogRow } from '@components/popups/chatPreview';
import cancelEvent from '@helpers/dom/cancelEvent';
import {getPeerDisplayName} from '@helpers/peerDisplayName';
import IS_SHARED_WORKER_SUPPORTED from '@environment/sharedWorkerSupport';
import appImManager from '@lib/appImManager';
import createSubmenuTrigger from '@components/createSubmenuTrigger';
import memoizeAsyncWithTTL from '@helpers/memoizeAsyncWithTTL';
import { openRemoveFeePopup } from '@components/chat/removeFee';
import canRemoveCommunityPeer from '@appManagers/utils/communities/canRemovePeer';
import leaveCommunityWithConfirmation, { canLeaveCommunity } from '@components/communities/leaveCommunity';
import clearHistoryWithConfirmation from '@components/clearHistory';
import removeChatFromCommunityWithConfirmation from '@components/communities/removeChatFromCommunity';
import { showCommunityMutePopup, unmuteCommunity } from '@components/communities/communityMute';
import {canOpenPopout, openChatInNewWindow} from '@lib/popoutBridge';
import backend from '@backend';
import {getPeerDeleteButtonText} from '@helpers/peerDialogType';
import {CAN_HIDE_TOPIC, FOLDER_ID_ARCHIVE, GENERAL_TOPIC_ID, REAL_FOLDERS} from '@backend/constants';

function isCollapsedCommunityPeer(peer) {
    return !backend.model.peer.isForbidden(peer) &&
        backend.model.peer.isCommunity(peer) &&
        !backend.model.peer.isLeft(peer) &&
        backend.model.peer.isCollapsedInDialogs(peer);
}
export default class DialogsContextMenu {
    constructor() {
        this.isCommunityDialog = false;
        this.isCommunityCollapsed = false;
        this.createAddToFolderSubmenu = (_a) => (async({ middleware }) => {
            if (!backend.model.dialog.isDialog(this.dialog))
                return;
            const { default: AddToFolderDropdownMenu, fetchDialogFilters } = await import('./addToFolderDropdownMenu');
            const filters = await fetchDialogFilters();
            if (!middleware())
                return;
            const menu = new AddToFolderDropdownMenu;
            menu.feedProps({
                dialog: this.dialog,
                filters,
                currentFilter: () => appDialogsManager.filterId,
                onNewDialog: (dialog) => {
                    this.dialog = dialog;
                },
                onCleanup: () => {
                    this.addToFolderMenu = undefined;
                }
            });
            return this.addToFolderMenu = menu;
        })(...[_a]);
        this.hasAddToFolderOpen = () => !!this.addToFolderMenu;
        /**
         * A Community lists chats we can't open at all: one that would take a join request, or
         * one hidden behind a private link. Those rows still get the items that act on the LINK
         * (removing the chat from the Community), never the ones that open or read the chat.
         */
        this.canOpenCommunityChat = () => {
            return !this.communityChatKind ||
                this.communityChatKind === 'joined' ||
                this.communityChatKind === 'viewable';
        };
        this.hasFilters = memoizeAsyncWithTTL(() => (async() => {
            const filters = await backend.folders.list();
            return !!filters.filter(filter => !REAL_FOLDERS.has(filter.id)).length;
        })(), () => 1, 5000);
        this.onArchiveClick = () => (async() => {
            const dialog = await backend.messages.getDialogOnly(this.peerId);
            if (dialog) {
                backend.folders.movePeers([dialog.peerId], +!backend.model.dialog.folderId(dialog));
            }
        })();
        this.onHideTopicClick = () => {
            backend.forums.editTopic({
                peerId: this.peerId,
                topicId: this.threadId,
                hidden: true
            }).catch((error) => {
                if(error?.type !== 'TOPIC_NOT_MODIFIED') {
                    toastNew({langPackKey: 'Error.AnError'});
                }
            });
        };
        this.onToggleTopicClick = () => {
            backend.forums.editTopic({
                peerId: this.peerId,
                topicId: this.threadId,
                closed: !backend.model.dialog.isClosed(this.dialog)
            }).catch((error) => {
                if(error?.type !== 'TOPIC_NOT_MODIFIED') {
                    toastNew({langPackKey: 'Error.AnError'});
                }
            });
        };
        this.onPinClick = () => {
            var _a;
            const { peerId, filterId, threadId, dialog } = this;
            if (this.isCommunityDialog) {
                backend.communities.toggleCommunityPin(this.communityId, !backend.model.dialog.isPinned(this.communityDialog)).catch((err) => {
                    if (err.type === 'PINNED_DIALOGS_TOO_MUCH' ||
                        err.type === 'PINNED_TOO_MUCH') {
                        showLimitPopup('pin');
                    }
                });
                return;
            }
            const isSaved = backend.model.dialog.isSavedDialog(dialog);
            backend.messages.toggleDialogPin({
                peerId,
                filterId,
                topicOrSavedId: threadId
            }).catch((err) => (async() => {
                if (err.type === 'PINNED_DIALOGS_TOO_MUCH' || err.type === 'PINNED_TOO_MUCH') {
                    if (isSaved) {
                        showLimitPopup('savedPin');
                    }
                    else if (threadId) {
                        backend.session.getLimits().then(({pinnedTopics}) => {
                            toastNew({ langPackKey: 'LimitReachedPinnedTopics', langPackArguments: [pinnedTopics] });
                        });
                    }
                    else if (!REAL_FOLDERS.has(filterId)) {
                        toastNew({ langPackKey: 'PinFolderLimitReached' });
                    }
                    else {
                        showLimitPopup('pin');
                    }
                }
            })());
        };
        this.onUnmuteClick = () => {
            if (this.isCommunityDialog) {
                unmuteCommunity(this.communityId);
                return;
            }
            backend.messages.togglePeerMute({ peerId: this.peerId, mute: false, threadId: this.threadId });
        };
        this.onMuteClick = () => {
            if (this.isCommunityDialog) {
                showCommunityMutePopup(this.communityId);
                return;
            }
            PopupElement.createPopup(PopupMute, this.peerId, this.threadId);
        };
        this.onPreviewClick = () => {
            showChatPreviewPopup({
                peerId: this.monoforumParentPeerId || this.peerId,
                monoforumThreadId: this.monoforumParentPeerId ? this.peerId : undefined,
                threadId: this.threadId,
                anchor: chatPreviewAnchorFromDialogRow(this.li)
            });
        };
        this.onUnreadClick = () => (async() => {
            const { peerId, dialog } = this;
            if (this.isCommunityDialog) {
                await backend.communities.markCommunityRead(this.communityId);
                return;
            }
            if (!backend.model.dialog.isDialog(dialog) && !backend.model.dialog.isForumTopic(dialog) && !backend.model.dialog.isMonoforumDialog(dialog))
                return;
            if (this.monoforumParentPeerId) {
                backend.messages.markDialogUnread({
                    peerId: this.monoforumParentPeerId,
                    monoforumThreadId: this.peerId,
                    read: !!backend.model.dialog.unreadCount(dialog)
                });
            }
            else if (backend.model.dialog.unreadCount(dialog)) {
                if (!this.threadId) {
                    backend.messages.markDialogUnread({ peerId, read: true });
                }
                else {
                    backend.messages.readHistory({ peerId, maxId: backend.model.dialog.topMessageId(dialog), threadId: this.threadId });
                }
            }
            else if (!this.threadId) {
                backend.messages.markDialogUnread({ peerId });
            }
        })();
        this.verifyToggleFee = (requirePayment) => (async() => {
            var _a, _b;
            if (!this.monoforumParentPeerId || !backend.model.dialog.isMonoforumDialog(this.dialog))
                return false;
            const chat = await backend.chats.getChat(this.monoforumParentPeerId.toChatId());
            console.log('my-debug', { chat, requirePayment });
            if (!backend.model.peer.isChannel(chat) || !backend.model.peer.paidMessagesStars(chat))
                return false;
            return requirePayment ? backend.model.dialog.hasNoPaidMessagesException(this.dialog) : !backend.model.dialog.hasNoPaidMessagesException(this.dialog);
        })();
        this.onToggleFeeClick = (requirePayment) => (async() => {
            const peerId = this.peerId;
            const parentPeerId = this.monoforumParentPeerId;
            if (!peerId || !parentPeerId)
                return;
            try {
                await openRemoveFeePopup({ peerId, parentPeerId, requirePayment });
            }
            catch (_a) { }
        })();
        this.onRemoveFromCommunityClick = () => {
            const communityId = this.communityId;
            const peerId = this.peerId;
            if (!communityId || !peerId) {
                return;
            }
            void removeChatFromCommunityWithConfirmation({
                communityId,
                peerId
            });
        };
        this.onLeaveCommunityClick = () => {
            void leaveCommunityWithConfirmation({
                communityId: this.communityId
            });
        };
        this.createHistorySubmenu = async(context) => {
            const {createChatHistorySubmenu} = await import('@components/chat/history/chatHistoryActions');
            return createChatHistorySubmenu({
                peerId: this.peerId,
                threadId: this.threadId
            }, context);
        };
        this.onClearHistoryClick = () => {
            void clearHistoryWithConfirmation({
                peerId: this.peerId
            });
        };
        this.onOpenInNewWindowClick = (e) => {
            const peerId = this.peerId;
            const threadId = this.threadId;
            const titleFromDom = this.li?.querySelector?.('.peer-title')?.textContent?.trim();
            const peer = backend.peers.peek(peerId);
            const titleFromPeer = getPeerDisplayName(peer) || undefined;
            const title = titleFromDom || titleFromPeer;
            void openChatInNewWindow({peerId, threadId, title});
            cancelEvent(e);
        };
        this.onDeleteClick = () => {
            PopupElement.createPopup(PopupDeleteDialog, this.peerId, undefined, undefined, this.threadId, this.monoforumParentPeerId);
        };
    }
    attach(element) {
        createContextMenu({
            listenTo: element,
            buttons: this.getButtons(),
            onOpen: (e, li) => (async() => {
                this.li = li;
                li.classList.add('menu-open');
                this.peerId = li.dataset.peerId.toPeerId();
                this.communityId = li.dataset.communityId ?
                    (+li.dataset.communityId).toChatId() :
                    undefined;
                this.communityChatKind = li.dataset.communityChatKind;
                this.isCommunityDialog = !!this.communityId &&
                    !this.communityChatKind &&
                    this.peerId.toChatId() === this.communityId;
                this.communityDialog = this.isCommunityDialog ?
                    backend.communities.peekCommunityDialog(this.communityId) :
                    undefined;
                this.isCommunityCollapsed = !!this.communityChatKind &&
                    isCollapsedCommunityPeer(backend.chats.peekChat(this.communityId));
                this.threadId = +li.dataset.threadId || undefined;
                this.monoforumParentPeerId = +li.dataset.monoforumParentPeerId || undefined;
                if (li.dataset.isAllChats) {
                    throw 'All chats dialog';
                }
                this.dialog = this.isCommunityDialog ?
                    undefined :
                    this.monoforumParentPeerId ?
                        await backend.monoforums.getDialogByParent(this.monoforumParentPeerId, this.peerId) :
                        await backend.dialogs.getAnyDialog(this.peerId, this.threadId);
                this.filterId = this.threadId ? undefined : appDialogsManager.filterId;
                this.canManageTopics = backend.model.dialog.isForumTopic(this.dialog) ? await backend.dialogs.canManageTopic(this.dialog) : undefined;
                this.canDelete = await this.checkIfCanDelete();
                this.canRemoveFromCommunity = !!this.communityId &&
                    canRemoveCommunityPeer(backend.chats.peekChat(this.communityId), backend.peers.peek(this.peerId));
            })(),
            onOpenBefore: () => (async() => {
                var _a;
                (_a = this.buttons) === null || _a === void 0 ? void 0 : _a.forEach(button => { var _a; return (_a = button === null || button === void 0 ? void 0 : button.onOpen) === null || _a === void 0 ? void 0 : _a.call(button); });
                // delete button
                const langPackKey = this.threadId ? 'Delete' : await getPeerDeleteButtonText(this.peerId);
                const lastButton = this.buttons[this.buttons.length - 1];
                if (lastButton === null || lastButton === void 0 ? void 0 : lastButton.element) {
                    lastButton.element.lastChild.replaceWith(i18n(langPackKey));
                }
            })(),
            onClose: () => {
                var _a;
                (_a = this.buttons) === null || _a === void 0 ? void 0 : _a.forEach(button => { var _a; return (_a = button === null || button === void 0 ? void 0 : button.onClose) === null || _a === void 0 ? void 0 : _a.call(button); });
                this.li.classList.remove('menu-open');
                this.li =
                    this.peerId =
                        this.dialog =
                            this.filterId =
                                this.threadId =
                                    this.monoforumParentPeerId =
                                        this.canManageTopics = undefined;
                this.canRemoveFromCommunity = undefined;
                this.communityId = undefined;
                this.communityDialog = undefined;
                this.isCommunityDialog = false;
                this.communityChatKind = undefined;
                this.isCommunityCollapsed = false;
            },
            findElement: (e) => {
                return findDialogListElement(e.target);
            }
        });
    }
    getButtons() {
        if (this.buttons) {
            return this.buttons;
        }
        const [appSettings] = useAppSettings();
        this.buttons = [{
                icon: 'newtab',
                text: 'OpenInNewTab',
                onClick: (e) => {
                    appDialogsManager.openDialogInNewTab(this.li);
                    cancelEvent(e);
                },
                verify: () => IS_SHARED_WORKER_SUPPORTED &&
                    !this.monoforumParentPeerId &&
                    this.canOpenCommunityChat()
            }, {
                icon: 'newtab',
                regularText: 'Open in New Window',
                onClick: this.onOpenInNewWindowClick,
                verify: () => canOpenPopout() &&
                    !this.monoforumParentPeerId &&
                    !this.isCommunityDialog &&
                    this.canOpenCommunityChat()
            }, {
                icon: 'topics',
                text: 'Community.View',
                onClick: () => {
                    appDialogsManager.toggleForumTabByPeerId(this.peerId, true, false);
                },
                verify: () => this.isCommunityDialog
            }, {
                icon: 'eye',
                text: 'ChatList.Context.Preview',
                onClick: this.onPreviewClick,
                // a Community chat we only watch has no dialog of its own, but its history is
                // right there in the row — and shift+click already previews it
                verify: () => !!this.dialog || this.communityChatKind === 'viewable'
            }, {
                icon: 'topics',
                text: 'TopicViewAsTopics',
                onClick: () => {
                    appImManager.toggleViewAsMessages(this.peerId, false);
                },
                // the flag outlives the forum it was set for, so ask the peer too
                verify: () => backend.model.peer.isForum(backend.peers.peek(this.peerId)) &&
                    backend.model.dialog.isViewForumAsMessages(this.dialog)
            }, {
                icon: 'topics',
                text: 'SavedViewAsChats',
                onClick: () => {
                    appImManager.toggleViewAsMessages(this.peerId, false);
                },
                verify: () => this.peerId === backend.session.peekMyId() && !appSettings.savedAsForum && !this.threadId
            }, {
                icon: 'message',
                text: 'SavedViewAsMessages',
                onClick: () => {
                    appImManager.toggleViewAsMessages(this.peerId, true);
                },
                verify: () => this.peerId === backend.session.peekMyId() && appSettings.savedAsForum && !this.threadId
            }, {
                icon: 'unread',
                text: 'MarkAsUnread',
                onClick: this.onUnreadClick,
                verify: () => (async() => {
                    return !!this.dialog &&
                        !this.isCommunityDialog &&
                        !this.threadId &&
                        !(await backend.messages.isDialogUnread(this.dialog));
                })()
            }, {
                icon: 'readchats',
                text: 'MarkAsRead',
                onClick: this.onUnreadClick,
                verify: () => {
                    var _a, _b;
                    return this.isCommunityDialog ?
                        !!(((_a = this.communityDialog) === null || _a === void 0 ? void 0 : _a.unreadCount) ||
                            ((_b = this.communityDialog) === null || _b === void 0 ? void 0 : _b.unreadMarked)) :
                        !!this.dialog &&
                            backend.messages.isDialogUnread(this.dialog);
                }
            }, createSubmenuTrigger({
                options: {
                    icon: 'folder',
                    text: 'AddToFolder',
                    communityChat: 'expanded',
                    onClose: () => {
                        var _a, _b, _c;
                        (_c = (_a = this.addToFolderMenu) === null || _a === void 0 ? void 0 : (_b = _a.controls).closeTooltip) === null || _c === void 0 ? void 0 : _c.call(_b);
                    },
                    verify: () => backend.model.dialog.isDialog(this.dialog) && this.hasFilters()
                },
                createSubmenu: this.createAddToFolderSubmenu
            }), {
                icon: 'pin',
                text: 'ChatList.Context.Pin',
                communityChat: 'expanded',
                onClick: this.onPinClick,
                verify: () => (async() => {
                    var _a, _b;
                    if (this.isCommunityDialog) {
                        return !backend.model.dialog.isPinned(this.communityDialog);
                    }
                    if (!this.dialog)
                        return false;
                    if (backend.model.dialog.isMonoforumDialog(this.dialog))
                        return false;
                    if (backend.model.dialog.isSavedDialog(this.dialog)) {
                        return !backend.model.dialog.isPinned(this.dialog);
                    }
                    if (this.threadId && !this.canManageTopics) {
                        return false;
                    }
                    const isPinned = this.filterId !== undefined && this.filterId > 1 ?
                        (await backend.messages.getFilter(this.filterId)).pinnedPeerIds.includes(this.dialog.peerId) :
                        backend.model.dialog.isPinned(this.dialog);
                    return !isPinned;
                })()
            }, {
                icon: 'unpin',
                text: 'ChatList.Context.Unpin',
                communityChat: 'expanded',
                onClick: this.onPinClick,
                verify: () => (async() => {
                    var _a, _b;
                    if (this.isCommunityDialog) {
                        return backend.model.dialog.isPinned(this.communityDialog);
                    }
                    if (!this.dialog)
                        return false;
                    if (backend.model.dialog.isMonoforumDialog(this.dialog))
                        return false;
                    if (backend.model.dialog.isSavedDialog(this.dialog)) {
                        return backend.model.dialog.isPinned(this.dialog);
                    }
                    if (this.threadId && !this.canManageTopics) {
                        return false;
                    }
                    const isPinned = this.filterId !== undefined && this.filterId > 1 ?
                        (await backend.messages.getFilter(this.filterId)).pinnedPeerIds.includes(this.dialog.peerId) :
                        backend.model.dialog.isPinned(this.dialog);
                    return isPinned;
                })()
            }, {
                icon: 'mute',
                text: 'ChatList.Context.Mute',
                onClick: this.onMuteClick,
                verify: () => (async() => {
                    if (this.isCommunityDialog) {
                        // await it: the managers are async proxies, and `!promise` is always false
                        return !(await backend.communities.isCommunityMuted(this.communityId));
                    }
                    return !!this.dialog &&
                        !this.monoforumParentPeerId &&
                        this.peerId !== backend.session.peekMyId() &&
                        !(await backend.account.isPeerMuted({
                            peerId: this.peerId,
                            threadId: this.threadId
                        }));
                })()
            }, {
                icon: 'unmute',
                text: 'ChatList.Context.Unmute',
                onClick: this.onUnmuteClick,
                verify: () => {
                    if (this.isCommunityDialog) {
                        return backend.communities.isCommunityMuted(this.communityId);
                    }
                    return !!this.dialog &&
                        !this.monoforumParentPeerId &&
                        this.peerId !== backend.session.peekMyId() &&
                        backend.account.isPeerMuted({
                            peerId: this.peerId,
                            threadId: this.threadId
                        });
                }
            }, {
                icon: 'archive',
                text: 'Archive',
                communityChat: 'expanded',
                onClick: this.onArchiveClick,
                verify: () => backend.model.dialog.isDialog(this.dialog) &&
                    !this.threadId &&
                    !this.monoforumParentPeerId &&
                    backend.model.dialog.folderId(this.dialog) !== FOLDER_ID_ARCHIVE &&
                    this.peerId !== backend.session.peekMyId()
            }, {
                icon: 'unarchive',
                text: 'Unarchive',
                communityChat: 'expanded',
                onClick: this.onArchiveClick,
                verify: () => backend.model.dialog.isDialog(this.dialog) &&
                    !this.threadId &&
                    !this.monoforumParentPeerId &&
                    backend.model.dialog.folderId(this.dialog) === FOLDER_ID_ARCHIVE &&
                    this.peerId !== backend.session.peekMyId()
            }, {
                icon: 'group',
                text: 'Community.ShowSeparately',
                onClick: () => {
                    backend.communities.toggleCollapsedInDialogs(this.communityId, false).catch((error) => {
                        console.error('ungroup community error', error);
                        toastNew({ langPackKey: 'Error.AnError' });
                    });
                },
                verify: () => this.isCommunityDialog
            }, {
                icon: 'logout',
                className: 'danger',
                text: 'Community.Leave',
                onClick: this.onLeaveCommunityClick,
                verify: () => this.isCommunityDialog && canLeaveCommunity(backend.chats.peekChat(this.communityId))
            }, CAN_HIDE_TOPIC ? {
                icon: 'hide',
                text: 'Hide',
                onClick: this.onHideTopicClick,
                verify: () => {
                    return this.canManageTopics && this.dialog.id === GENERAL_TOPIC_ID;
                }
            } : undefined, {
                icon: 'lock',
                text: 'CloseTopic',
                onClick: this.onToggleTopicClick,
                verify: () => {
                    return !backend.model.peer.isBotForumView(backend.peers.peek(this.peerId)) && this.canManageTopics && !backend.model.dialog.isClosed(this.dialog);
                }
            }, {
                icon: 'lockoff',
                text: 'RestartTopic',
                onClick: this.onToggleTopicClick,
                verify: () => {
                    return this.canManageTopics && backend.model.dialog.isClosed(this.dialog);
                }
            }, {
                icon: 'dollar_circle',
                text: 'PaidMessages.ChargeFee',
                onClick: () => this.onToggleFeeClick(true),
                verify: () => this.verifyToggleFee(true)
            }, {
                icon: 'dollar_circle_x',
                text: 'PaidMessages.RemoveFee',
                onClick: () => this.onToggleFeeClick(false),
                verify: () => this.verifyToggleFee(false)
            }, {
                // NOT the trash: this unlinks the chat, it doesn't delete it — and the Delete item
                // right below would otherwise wear the very same icon
                icon: 'crossround',
                className: 'danger',
                text: 'Community.RemoveChat',
                communityChat: 'only',
                onClick: this.onRemoveFromCommunityClick,
                verify: () => this.canRemoveFromCommunity
            }, createSubmenuTrigger({
                options: {
                    icon: 'recent',
                    text: 'ChatHistory.Menu',
                    verify: () => !!this.dialog &&
                        !this.threadId &&
                        !this.monoforumParentPeerId &&
                        !this.communityChatKind &&
                        !this.isCommunityDialog
                },
                createSubmenu: this.createHistorySubmenu
            }), {
                icon: 'message_crossed',
                text: 'ClearHistory',
                onClick: this.onClearHistoryClick,
                verify: () => !!this.dialog &&
                    !this.threadId &&
                    !this.monoforumParentPeerId &&
                    backend.model.peer.canClearHistory(backend.peers.peek(this.peerId))
            }, {
                icon: 'delete',
                className: 'danger',
                text: 'Delete',
                onClick: this.onDeleteClick,
                verify: () => this.canDelete
            }].filter(Boolean);
        // a chat row inside a Community panel is a dialog row like any other, so the items
        // stay the ones every dialog gets — only those that make no sense there are dropped
        for (const button of this.buttons) {
            const verify = button.verify;
            button.verify = () => {
                if (this.communityChatKind) {
                    if (button.communityChat === 'expanded' && this.isCommunityCollapsed) {
                        return false;
                    }
                }
                else if (button.communityChat === 'only') {
                    return false;
                }
                return verify ? verify() : true;
            };
        }
        return this.buttons;
    }
    checkIfCanDelete() {
        return (async() => {
            var _a, _b, _c;
            if (!this.dialog) {
                return false;
            }
            const chat = await backend.chats.getChat(this.peerId.toChatId());
            if (backend.model.peer.isMonoforum(chat) && (backend.model.peer.isLeft(chat) || backend.model.peer.isCreator(chat)))
                return false;
            if (this.threadId) {
                if (backend.model.dialog.isSavedDialog(this.dialog)) {
                    return true;
                }
                if (!this.canManageTopics) {
                    return false;
                }
                return this.dialog.id !== GENERAL_TOPIC_ID;
            }
            return true;
        })();
    }
}
