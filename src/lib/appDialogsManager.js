import PopupElement from '@components/popups';
import DialogsContextMenu from '@components/dialogsContextMenu';
import DotRenderer from '@components/dotRenderer';
import { horizontalMenuObjArgs } from '@components/horizontalMenu';
import { formatDateAccordingToTodayNew } from '@helpers/date';
import { IS_MOBILE_SAFARI } from '@environment/userAgent';
import { logger, LogTypes } from '@lib/logger';
import isNotifyMuted from '@appManagers/utils/notify/isMuted';
import rootScope from '@lib/rootScope';
import appImManager, { APP_TABS } from '@lib/appImManager';
import Button from '@components/button';
import SetTransition from '@components/singleTransition';
import { MOUNT_CLASS_TO } from '@config/debug';
import PeerTitle, { changeTitleEmojiColor } from '@components/peerTitle';
import I18n, { i18n, _i18n } from '@lib/langPack';
import findUpTag from '@helpers/dom/findUpTag';
import lottieLoader from '@lib/lottie/lottieLoader';
import wrapPhoto from '@components/wrappers/photo';
import { AppEditFolderTab } from '@components/solidJsTabs/tabs';
import appSidebarLeft from '@components/sidebarLeft';
import { attachClickEvent, simulateClickEvent } from '@helpers/dom/clickEvent';
import positionElementByIndex from '@helpers/dom/positionElementByIndex';
import replaceContent from '@helpers/dom/replaceContent';
import highlightText from '@helpers/dom/textHighlight';
import ConnectionStatusComponent from '@components/connectionStatus';
import { renderImageFromUrlPromise } from '@helpers/dom/renderImageFromUrl';
import { doubleRaf, fastRafPromise } from '@helpers/schedulers';
import liteMode from '@helpers/liteMode';
import Modes from '@config/modes';
import SortedUserList from '@components/sortedUserList';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import handleTabSwipe from '@helpers/dom/handleTabSwipe';
import windowSize from '@helpers/windowSize';
import isInDOM from '@helpers/dom/isInDOM';
import { setSendingStatus } from '@components/sendingStatus';
import { FOLDER_ID_ALL, FOLDER_ID_ARCHIVE, NULL_PEER_ID, REAL_FOLDERS } from '@appManagers/constants';
import mediaSizes from '@helpers/mediaSizes';
import appNavigationController from '@components/appNavigationController';
import appMediaPlaybackController from '@components/appMediaPlaybackController';
import appSidebarRight from '@components/sidebarRight';
import choosePhotoSize from '@appManagers/utils/photos/choosePhotoSize';
import renderDialogSubtitleParts from '@components/wrappers/dialogSubtitle';
import wrapMessageForReply from '@components/wrappers/messageForReply';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import isMessageRestricted, { isMessageSensitive } from '@appManagers/utils/messages/isMessageRestricted';
import getMediaFromMessage from '@appManagers/utils/messages/getMediaFromMessage';
import getMessageSenderPeerIdOrName from '@appManagers/utils/messages/getMessageSenderPeerIdOrName';
import wrapStickerEmoji from '@components/wrappers/stickerEmoji';
import getProxiedManagers from '@lib/getProxiedManagers';
import deferredPromise from '@helpers/cancellablePromise';
import middlewarePromise from '@helpers/middlewarePromise';
import appDownloadManager from '@lib/appDownloadManager';
import groupCallsController from '@lib/calls/groupCallsController';
import callsController from '@lib/calls/callsController';
import cancelEvent from '@helpers/dom/cancelEvent';
import noop from '@helpers/noop';
import pause from '@helpers/schedulers/pause';
import apiManagerProxy from '@lib/apiManagerProxy';
import {readForumUnreadCount} from '@components/autonomousDialogList/localDialogsPage';
import {getDialog, getForumTopics} from '@stores/dialogs';
import filterAsync from '@helpers/array/filterAsync';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import { getMiddleware } from '@helpers/middleware';
import getDialogMentionBadgeState from '@helpers/dialogMentionBadgeState';
import Row from '@components/row';
import SettingSection from '@components/settingSection';
import getMessageThreadId from '@appManagers/utils/messages/getMessageThreadId';
import formatNumber from '@helpers/number/formatNumber';
import AppSharedMediaTab from '@components/sidebarRight/tabs/sharedMediaTab';
import { dispatchHeavyAnimationEvent } from '@hooks/useHeavyAnimationCheck';
import shake from '@helpers/dom/shake';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import { AppChatFoldersTab } from '@components/solidJsTabs/tabs';
import eachTimeout from '@helpers/eachTimeout';
import PopupSharedFolderInvite from '@components/popups/sharedFolderInvite';
import showChatPreviewPopup, { chatPreviewAnchorFromDialogRow } from '@components/popups/chatPreview';
import showLimitPopup from '@components/popups/limit';
import StoriesList from '@components/stories/list';
import { createObservableSnapshot } from '@helpers/observableSnapshot';
import { avatarNew } from '@components/avatarNew';
import Icon from '@components/icon';
import { isDialog, isForumTopic, isMonoforumDialog, isSavedDialog } from '@appManagers/utils/dialogs/isDialog';
import { ChatType } from '@components/chat/chatType';
import rtmpCallsController from '@lib/calls/rtmpCallsController';
import IS_LIVE_STREAM_SUPPORTED from '@environment/liveStreamSupport';
import createFolderContextMenu from '@helpers/dom/createFolderContextMenu';
import { useAppSettings } from '@stores/appSettings';
import wrapMediaSpoiler from '@components/wrappers/mediaSpoiler';
import { renderPendingSuggestion } from '@components/sidebarLeft/pendingSuggestion';
import { renderNewAuthorization } from '@components/sidebarLeft/newAuthorization';
import { renderUnreadOnlyBar } from '@components/sidebarLeft/unreadOnlyBar';
import useChatListUnreadOnly from '@stores/chatListUnreadOnly';
import {useHasFolders} from '@stores/foldersSidebar';
import { useAppState } from '@stores/appState';
import {BADGE_TRANSITION_TIME, DIALOG_LIST_AVATAR_SIZE} from '@components/autonomousDialogList/constants';
import { AutonomousDialogList } from '@components/autonomousDialogList/dialogs';
import { setDialogTyping } from '@components/autonomousDialogList/base';
import { ForumTab } from '@components/forumTab/forumTab';
import findForumTabByPeerId from '@components/forumTab/findForumTabByPeerId';
import shouldOpenForumAsNavigationTab from '@components/forumTab/communityOpenMode';
import isCommunityChat from '@appManagers/utils/communities/isCommunity';
import { getCommunityPeerSubtitle } from '@components/communities/communityPeerStatus';
import { fillForumTabRegister } from '@components/forumTab/fillRegister';
import LazyLoadQueue from '@components/lazyLoadQueue';
import { fastSmoothScrollToStart } from '@helpers/fastSmoothScroll';
import ArchiveDialog, { archiveDialogTagName } from '@components/archiveDialog';
import { createArchiveDialogContextMenu } from '@components/archiveDialogContextMenu';
import FoldersTabs from '@components/foldersTabs';
import clamp from '@helpers/number/clamp';
import confirmationPopup from '@components/confirmationPopup';
import ListenerSetter from '@helpers/listenerSetter';
import { toastNew } from '@components/toast';
import { foldersSource } from '@stores/folders';
import { coordinateForumNavigation, getClickedRecentForumTopicId, getRecentForumTopicsOwner, projectRecentForumTopics, renderRecentForumTopics } from '@components/wrappers/recentForumTopics';
import setBadgeContent from '@helpers/setBadgeContent';
import LruCache from '@helpers/lruCache';
let nextBotAppTitleId = 0;
export const DIALOG_LIST_ELEMENT_TAG = 'A';
export const MAX_CACHED_FOLDER_VIEWS = 6;
const DIALOG_LOAD_COUNT = 20;
export function findDialogListElement(target) {
    if(target && typeof target.closest === 'function') {
        const direct = target.closest('a[data-peer-id], [data-peer-id].chatlist-chat');
        if(direct) {
            return direct;
        }
    }
    return findUpTag(target, DIALOG_LIST_ELEMENT_TAG);
}
function setPromiseMiddleware(obj, key) {
    const oldPromise = obj[key];
    oldPromise === null || oldPromise === void 0 ? void 0 : oldPromise.reject();
    // @ts-ignore
    const deferred = obj[key] = deferredPromise();
    deferred.catch(() => { }).finally(() => {
        if (obj[key] === deferred) {
            delete obj[key];
        }
    });
    const middleware = middlewarePromise(() => obj[key] === deferred);
    return { deferred, middleware };
}
function disposeTextHighlight(dom) {
    var _a;
    (_a = dom.textHighlight) === null || _a === void 0 ? void 0 : _a.dispose();
    dom.textHighlight = undefined;
}
/**
 * Whether the subtitle in the DOM is still exactly what `setLastMessage` put
 * there — anyone else writing into `lastMessageSpan` (a community dialog
 * falling back to its chat count, a search result, a sidebar picker) has to
 * invalidate the skip.
 */
function isRenderedSubtitleIntact(dom) {
    const parts = dom.lastMessageRenderParts;
    const { childNodes } = dom.lastMessageSpan;
    return !!parts &&
        parts.length === childNodes.length &&
        parts.every((part, idx) => part === childNodes[idx]);
}
function normalizeNotifyPeerTypeSettings(settings, base) {
    if(Array.isArray(settings)) {
        const [notifyBroadcasts, notifyUsers, notifyChats] = settings;
        return {
            ...(base || {}),
            ...(notifyBroadcasts ? {notifyBroadcasts} : {}),
            ...(notifyUsers ? {notifyUsers} : {}),
            ...(notifyChats ? {notifyChats} : {})
        };
    }
    if(settings) {
        return {
            ...(base || {}),
            ...settings
        };
    }
    return base;
}
function getFolderTitleTextColor(active) {
    return active ? 'primary-color' : 'secondary-text-color';
}
const BADGE_SIZE = 22;
const avatarSizeMap = {
    bigger: DIALOG_LIST_AVATAR_SIZE,
    abitbigger: 42,
    small: 32
};
export class DialogElement extends Row {
    constructor({ peerId, rippleEnabled = true, onlyFirstName = false, meAsSaved = true, avatarSize = 'bigger', autonomous, loadPromises, fromName, noIcons, threadId, monoforumParentPeerId, wrapOptions = {}, isMainList, filterId, withStories, controlled, dontSetActive, asAllChats, autoDeletePeriod, avatarElement, isBatch }) {
        var _a;
        super({
            clickable: true,
            noRipple: !rippleEnabled,
            havePadding: !threadId && asAllChats !== 'topics',
            title: true,
            titleRightSecondary: true,
            subtitle: true,
            subtitleRight: true,
            noWrap: true,
            asLink: true
        });
        this.isMainList = isMainList;
        this.filterId = filterId;
        this.subtitleRight.remove();
        const wrapMiddleware = wrapOptions === null || wrapOptions === void 0 ? void 0 : wrapOptions.middleware;
        this.middlewareHelper = wrapMiddleware ? wrapOptions.middleware.create() : (controlled ? getMiddleware() : undefined);
        const newWrapOptions = Object.assign({}, wrapOptions);
        if (this.middlewareHelper) {
            newWrapOptions.middleware = this.middlewareHelper.get();
        }
        const isSavedDialog = !!threadId && peerId === rootScope.myId;
        const isForumTopic = !!threadId && !isSavedDialog;
        const usePeerId = isSavedDialog ? threadId : peerId;
        const avatar = avatarElement || isForumTopic || asAllChats === 'topics' ?
            undefined :
            avatarNew({
                middleware: this.middlewareHelper.get(),
                size: avatarSizeMap[avatarSize],
                lazyLoadQueue: newWrapOptions.lazyLoadQueue,
                isDialog: !!meAsSaved,
                peerId: fromName ? NULL_PEER_ID : usePeerId,
                peerTitle: fromName,
                withStories,
                // Animate video avatars only in the primary chat list (withStories), not
                // in compact pickers / search rows.
                withVideoAvatar: withStories,
                wrapOptions: newWrapOptions,
                meAsNotes: isSavedDialog,
                asAllChats: asAllChats === 'monoforum',
                autoDeletePeriod
            });
        if(isBatch) {
            void avatar?.readyThumbPromise?.catch(noop);
        } else {
            loadPromises?.push(avatar?.readyThumbPromise);
        }
        const avatarEl = avatarElement || (avatar === null || avatar === void 0 ? void 0 : avatar.node);
        if (avatarEl) {
            avatarEl.classList.add('dialog-avatar');
            this.applyMediaElement(avatarEl, avatarSize);
        }
        const captionDiv = this.container;
        const titleSpanContainer = this.title;
        titleSpanContainer.classList.add('user-title');
        this.titleRow.classList.add('dialog-title');
        const isActive = !dontSetActive && !autonomous &&
            appImManager.chat &&
            appImManager.isSamePeer(appImManager.chat, {
                peerId: monoforumParentPeerId || peerId,
                monoforumThreadId: monoforumParentPeerId ? peerId : undefined,
                threadId: threadId,
                type: isSavedDialog ? ChatType.Saved : ChatType.Chat
            });
        const titleWrapOptions = Object.assign({ textColor: appDialogsManager.getTextColor(isActive) }, newWrapOptions);
        const peerTitle = this.peerTitle = new PeerTitle();
        const peerTitlePromise = peerTitle.update({
            peerId: usePeerId,
            fromName,
            dialog: meAsSaved,
            onlyFirstName,
            withIcons: !noIcons,
            threadId: isSavedDialog ? undefined : threadId,
            wrapOptions: titleWrapOptions,
            iconsColor: appDialogsManager.getPrimaryColor(isActive),
            meAsNotes: isSavedDialog,
            asAllChats
        });
        if(isBatch) {
            void peerTitlePromise?.catch(noop);
        } else {
            loadPromises?.push(peerTitlePromise);
        }
        if(
            !threadId &&
            !fromName &&
            !asAllChats &&
            usePeerId &&
            !(usePeerId === rootScope.myId && meAsSaved) &&
            !peerTitle.element.childNodes.length
        ) {
            const initialPeer = apiManagerProxy.getPeer(usePeerId);
            const initialTitle = initialPeer && (
                initialPeer._ === 'user' ?
                    (onlyFirstName ? initialPeer.first_name : [initialPeer.first_name, initialPeer.last_name].filter(Boolean).join(' ')) :
                    initialPeer.title
            );
            if(initialTitle) {
                peerTitle.element.textContent = initialTitle;
            }
        }
        titleSpanContainer.append(peerTitle.element);
        // const titleIconsPromise = generateTitleIcons(peerId).then((elements) => {
        //   titleSpanContainer.append(...elements);
        // });
        // if(loadPromises) {
        //   loadPromises.push(titleIconsPromise);
        // }
        // }
        const span = this.subtitle;
        // span.classList.add('user-last-message');
        const li = this.container;
        li.classList.add('chatlist-chat', 'chatlist-chat-' + avatarSize);
        if (!autonomous) {
            li.href = '#' + peerId;
        }
        // if(rippleEnabled) {
        //   ripple(li);
        // }
        if (avatarSize === 'bigger') {
            this.container.classList.add('row-big');
        }
        else if (avatarSize === 'small') {
            this.container.classList.add('row-small');
        }
        li.dataset.peerId = '' + peerId;
        if (threadId)
            li.dataset.threadId = '' + threadId;
        if (monoforumParentPeerId)
            li.dataset.monoforumParentPeerId = '' + monoforumParentPeerId;
        if (asAllChats)
            li.dataset.isAllChats = 'true';
        const statusSpan = document.createElement('span');
        statusSpan.classList.add('message-status', 'sending-status' /* , 'transition', 'reveal' */);
        const lastTimeSpan = document.createElement('span');
        lastTimeSpan.classList.add('message-time');
        const rightSpan = this.titleRight;
        rightSpan.classList.add('dialog-title-details');
        rightSpan.append(statusSpan, lastTimeSpan);
        this.subtitleRow.classList.add('dialog-subtitle', 'has-multiple-badges');
        // if(I18n.isRTL) {
        //   // this.subtitle.dir = '';
        //   // this.subtitle.dir = 'rtl';
        // }
        const dom = this.dom = {
            avatarEl: avatar,
            captionDiv,
            titleSpan: peerTitle.element,
            titleSpanContainer,
            statusSpan,
            lastTimeSpan,
            lastMessageSpan: span,
            containerEl: li,
            listEl: li,
            subtitleEl: this.subtitleRow,
            titleWrapOptions
        };
        // this will never happen for migrated legacy chat
        if (!autonomous) {
            li.dialogDom = dom;
            if (isMainList && !asAllChats && ((_a = appDialogsManager.forumTab) === null || _a === void 0 ? void 0 : _a.peerId) === peerId && !threadId) {
                li.classList.add('is-forum-open');
            }
        }
        if (isActive) {
            appDialogsManager.setDialogActive(li, true);
        }
    }
    destroy() {
        var _a;
        (_a = this.middlewareHelper) === null || _a === void 0 ? void 0 : _a.destroy();
        disposeTextHighlight(this.dom);
    }
    updateTitle(fromName) {
        return this.peerTitle.update({ fromName });
    }
    remove() {
        this.destroy();
        this.dom.listEl.remove();
    }
    setMuted(isMuted, transitionDuration = 0) {
        const { dom } = this;
        const wasMuted = dom.listEl.classList.contains('is-muted') &&
            !dom.listEl.classList.contains('backwards');
        if (isMuted === wasMuted) {
            return;
        }
        if (isMuted && !dom.mutedIcon) {
            dom.mutedIcon = Icon('nosound', 'dialog-muted-icon');
            dom.titleSpanContainer.append(dom.mutedIcon);
        }
        SetTransition({
            element: dom.listEl,
            className: 'is-muted',
            forwards: isMuted,
            duration: transitionDuration,
            onTransitionEnd: !isMuted ? (() => {
                var _a;
                (_a = dom.mutedIcon) === null || _a === void 0 ? void 0 : _a.remove();
                delete dom.mutedIcon;
            }) : undefined
        });
    }
    createPinnedBadge() {
        if(this.dom.pinnedBadge)
            return;
        const badge = this.dom.pinnedBadge = document.createElement('div');
        badge.className = `dialog-subtitle-badge badge badge-icon badge-${BADGE_SIZE} dialog-subtitle-badge-pinned`;
        badge.append(Icon('pinnedchat_filled'));
        this.dom.subtitleEl.append(badge);
    }
    createUnreadBadge() {
        if (this.dom.unreadBadge)
            return;
        const badge = this.dom.unreadBadge = document.createElement('div');
        badge.className = `dialog-subtitle-badge badge identity-circle badge-${BADGE_SIZE} dialog-subtitle-badge-unread`;
        this.dom.subtitleEl.append(badge);
    }
    createUnreadAvatarBadge() {
        if (this.dom.unreadAvatarBadge)
            return;
        const badge = this.dom.unreadAvatarBadge = document.createElement('div');
        badge.className = `dialog-subtitle-badge badge identity-circle badge-${BADGE_SIZE} avatar-badge`;
        this.dom.listEl.append(badge);
    }
    createMentionsBadge() {
        if (this.dom.mentionsBadge)
            return;
        const badge = this.dom.mentionsBadge = document.createElement('div');
        badge.className = `dialog-subtitle-badge badge identity-circle badge-${BADGE_SIZE} mention mention-badge dialog-subtitle-badge-mention`;
        setBadgeContent(badge, '@');
        this.dom.subtitleEl.append(badge);
    }
    createReactionsBadge() {
        if (this.dom.reactionsBadge)
            return;
        const badge = this.dom.reactionsBadge = document.createElement('div');
        badge.className = `dialog-subtitle-badge badge identity-circle badge-${BADGE_SIZE} reaction-badge dialog-subtitle-badge-reaction`;
        badge.append(Icon('reactions_filled'));
        this.dom.subtitleEl.append(badge);
    }
    createPollVotesBadge() {
        if (this.dom.pollVotesBadge)
            return;
        const badge = this.dom.pollVotesBadge = document.createElement('div');
        badge.className = `dialog-subtitle-badge badge identity-circle badge-${BADGE_SIZE} poll-vote-badge dialog-subtitle-badge-pollvote`;
        badge.append(Icon('poll'));
        this.dom.subtitleEl.append(badge);
    }
    createBotAppButton() {
        if(this.dom.botAppButton) return;
        const button = this.dom.botAppButton = Button(
            `dialog-subtitle-badge badge badge-${BADGE_SIZE} btn-color-primary dialog-subtitle-badge-bot-app`,
            {text: 'Open', noRipple: true, asDiv: !Modes.a11y}
        );
        // * every such button says "Open" - it is the bot's name that tells them apart
        const {titleSpan} = this.dom;
        titleSpan.id ||= `dialog-title-${++nextBotAppTitleId}`;
        button.setAttribute('aria-describedby', titleSpan.id);
        // * the list opens the chat on a press anywhere in the row (setListClickListener), but not on this
        button.dataset.dialogListAction = 'true';
        button.addEventListener('click', (e) => {
            cancelEvent(e); // * the row is a link
            const peerId = this.dom.listEl.dataset.peerId.toPeerId();
            // * turning the confirmation down rejects, and leaves nothing to do
            appImManager.openWebApp({botId: peerId.toUserId(), main: true, peerId}).catch(noop);
        });
        this.dom.subtitleEl.append(button);
    }
    setBadgeState(options) {
        const transitionDuration = options.transitionDuration || 0;
        this.setMuted(options.muted, transitionDuration);
        const previous = this.lastBadgeState;
        const botApp = !!options.botApp;
        // * the bot's button takes the pin's place instead of covering it, as the unread badge does
        const pinned = options.pinned && !botApp;
        const mounted = {
            pinnedBadge: !!this.dom.pinnedBadge,
            unreadBadge: !!this.dom.unreadBadge,
            unreadAvatarBadge: !!this.dom.unreadAvatarBadge,
            mentionsBadge: !!this.dom.mentionsBadge,
            reactionsBadge: !!this.dom.reactionsBadge,
            pollVotesBadge: !!this.dom.pollVotesBadge,
            botAppButton: !!this.dom.botAppButton
        };
        const states = [
            ['pinnedBadge', pinned],
            ['unreadBadge', options.unread],
            ['unreadAvatarBadge', options.unreadAvatar],
            ['mentionsBadge', options.mentions],
            ['reactionsBadge', options.reactions],
            ['pollVotesBadge', options.pollVotes],
            ['botAppButton', botApp]
        ];
        // * the bot's button and the badges of the subtitle take turns in one place, so whatever
        // * leaves it to the other leaves from where it stands - measured before the newcomer is
        // * appended and pushes it aside
        if(transitionDuration && previous && previous.botAppButton !== botApp) {
            this.holdBadgesInPlace(states
                .filter(([key, visible]) => key !== 'unreadAvatarBadge' && !visible && previous[key] && this.dom[key])
                .map(([key]) => this.dom[key]));
        }
        if(pinned)
            this.createPinnedBadge();
        if(options.unread)
            this.createUnreadBadge();
        if(options.unreadAvatar)
            this.createUnreadAvatarBadge();
        if(options.mentions)
            this.createMentionsBadge();
        if(options.reactions)
            this.createReactionsBadge();
        if(options.pollVotes)
            this.createPollVotesBadge();
        if(botApp)
            this.createBotAppButton();
        const subtitleBadgesLength = [
            pinned,
            options.unread,
            options.mentions,
            options.reactions,
            options.pollVotes,
            botApp
        ].filter(Boolean).length;
        const hasOnlyPinnedBadge = pinned && subtitleBadgesLength === 1;
        // * `SetTransition` keeps `animating` on the element for the whole duration,
        // * and `.has-only-pinned-badge:not(.animating)` drops the subtitle's trailing
        // * margin while it is there. Replaying it for an unchanged state makes the
        // * subtitle of every pinned row widen and snap back — a visible blink.
        if (!previous || previous.hasOnlyPinnedBadge !== hasOnlyPinnedBadge) {
            SetTransition({
                element: this.subtitleRow,
                className: 'has-only-pinned-badge',
                forwards: hasOnlyPinnedBadge,
                duration: transitionDuration
            });
        }
        for (const [key, visible] of states) {
            if (!this.dom[key]) {
                continue;
            }
            // an already mounted badge that keeps its visibility needs no transition
            if (mounted[key] && (previous === null || previous === void 0 ? void 0 : previous[key]) === visible) {
                continue;
            }
            this.toggleBadgeByKey(key, visible, mounted[key], !transitionDuration);
        }
        if (options.unread && this.dom.unreadBadge) {
            if (options.unreadText !== undefined && options.unreadText !== (previous === null || previous === void 0 ? void 0 : previous.unreadText)) {
                setBadgeContent(this.dom.unreadBadge, options.unreadText);
            }
            this.dom.unreadBadge.classList.add('unread');
            this.dom.unreadBadge.classList.toggle('mention', !!options.unreadMention);
        }
        if (options.unreadAvatar && this.dom.unreadAvatarBadge) {
            if (options.unreadAvatarText !== undefined && options.unreadAvatarText !== (previous === null || previous === void 0 ? void 0 : previous.unreadAvatarText)) {
                setBadgeContent(this.dom.unreadAvatarBadge, options.unreadAvatarText);
            }
            this.dom.unreadAvatarBadge.classList.add('unread');
            this.dom.unreadAvatarBadge.classList.toggle('mention', !!options.unreadMention);
        }
        this.lastBadgeState = {
            pinnedBadge: pinned,
            unreadBadge: options.unread,
            unreadAvatarBadge: options.unreadAvatar,
            mentionsBadge: options.mentions,
            reactionsBadge: options.reactions,
            pollVotesBadge: options.pollVotes,
            botAppButton: botApp,
            hasOnlyPinnedBadge,
            unreadText: options.unreadText,
            unreadAvatarText: options.unreadAvatarText
        };
    }
    holdBadgesInPlace(badges) {
        const row = this.subtitleRow;
        if(!badges.length || !row.isConnected) {
            return;
        }
        // * all measured before any is lifted, as lifting one moves the rest
        const isRTL = I18n.getIsRTL();
        const width = row.clientWidth;
        const places = badges.map((badge) => ({
            badge,
            top: badge.offsetTop,
            inlineEnd: isRTL ? badge.offsetLeft : width - badge.offsetLeft - badge.offsetWidth
        }));
        for(const {badge, top, inlineEnd} of places) {
            badge.style.setProperty('--held-top', top + 'px');
            badge.style.setProperty('--held-inline-end', inlineEnd + 'px');
            badge.classList.add('is-held-in-place');
        }
    }
    toggleBadgeByKey(key, hasBadge, justCreated, batch) {
        if(this.lastBadgeState && key in this.lastBadgeState) {
            this.lastBadgeState[key] = hasBadge;
        }
        // * called back before it was gone
        if(hasBadge) {
            this.dom[key].classList.remove('is-held-in-place');
        }
        SetTransition({
            element: this.dom[key],
            className: 'is-visible',
            forwards: hasBadge,
            duration: batch ? 0 : BADGE_TRANSITION_TIME,
            onTransitionEnd: hasBadge ? undefined : () => {
                this.dom[key].remove();
                delete this.dom[key];
            },
            useRafs: !justCreated || !isInDOM(this.dom[key]) ? 2 : 0
        });
    }
}
const TEST_TOP_NOTIFICATION = true ? undefined : () => ({
    _: 'chatlists.chatlistUpdates',
    chats: [],
    users: [],
    missing_peers: [{
            _: 'peerUser',
            user_id: rootScope.myId.toUserId()
        }]
});
export class AppDialogsManager {
    constructor() {
        this.chatsContainer = document.getElementById('chatlist-container');
        this.log = logger('DIALOGS', LogTypes.Log | LogTypes.Error | LogTypes.Warn | LogTypes.Debug);
        this.folders = {
            menu: undefined,
            menuScrollContainer: undefined,
            menuGradient: undefined,
            container: document.getElementById('folders-container')
        };
        this.filtersRendered = {};
        this.lastActiveElements = new Set();
        this.initedListeners = false;
        this.forumTabByPeerIdPromises = new Map();
        this.xds = {};
        this.maxCachedFolderViews = MAX_CACHED_FOLDER_VIEWS;
        this.pinnedTransitionFolderId = undefined;
        this.folderViewCache = new LruCache({
            maxSize: this.maxCachedFolderViews,
            isPinned: (folderId) => folderId === FOLDER_ID_ALL ||
                folderId === FOLDER_ID_ARCHIVE ||
                folderId === this.filterId ||
                folderId === this.pinnedTransitionFolderId,
            onEvict: (folderId) => this.destroyFolderView(folderId, {replaceWithPlaceholder: true})
        });
        this.listRefillAnimations = [];
        this.listRefillGeneration = 0;
        const unreadOnlyBarSnapshot = createObservableSnapshot(false);
        const unreadOnlyBarGetter = () => unreadOnlyBarSnapshot.getSnapshot();
        unreadOnlyBarGetter.subscribe = unreadOnlyBarSnapshot.subscribe;
        this.unreadOnlyBarShown = [unreadOnlyBarGetter, unreadOnlyBarSnapshot.setSnapshot];
        this.onTabChange = () => {
            var _a;
            const { filterId } = this;
            this.xd = this.ensureFolderView(filterId) || this.xds[filterId];
            this.pinnedTransitionFolderId = undefined;
            this.evictFolderViews();
            const isAlreadyLoaded = !!this.xd.loadedDialogsAtLeastOnce && this.xd.sortedList.itemsLength() > 0;
            if(!isAlreadyLoaded) {
                this.xd.reset();
            }
            // * held where it was while it left under a bar that came (`setUnreadOnly`)
            this.xd.scrollable.container.style.paddingTop = '';
            (_a = this.cancelChatlistUpdatesFetching) === null || _a === void 0 ? void 0 : _a.call(this);
            this.cancelChatlistUpdatesFetching = undefined;
            this.fetchChatlistUpdates = undefined;
            const promise = isAlreadyLoaded ?
                (this.xd.needsRefreshOnActivate ? this.xd.refreshFromStorage() : Promise.resolve()) :
                this.xd.onChatsScroll();
            if (!REAL_FOLDERS.has(filterId)) {
                Promise.all([
                    this.managers.filtersStorage.getFilter(filterId),
                    this.managers.apiManager.getAppConfig()
                    // promise.then(({renderPromise}) => renderPromise).catch(() => {})
                ]).then(([filter, appConfig]) => {
                    var _a;
                    if (TEST_TOP_NOTIFICATION ? false : (filter === null || filter === void 0 ? void 0 : filter._) !== 'dialogFilterChatlist' || this.filterId !== filterId) {
                        return;
                    }
                    const updatePeriod = ((_a = appConfig.chatlist_update_period) !== null && _a !== void 0 ? _a : 3600) * 1000;
                    const filterRendered = this.filtersRendered[filterId];
                    let updatedTime = filterRendered.topNotification && !TEST_TOP_NOTIFICATION ?
                        filter.updatedTime || 0 :
                        0;
                    let fetching = false;
                    this.fetchChatlistUpdates = () => {
                        updatedTime = Date.now();
                        if (fetching) {
                            return;
                        }
                        fetching = true;
                        const promise = TEST_TOP_NOTIFICATION ?
                            Promise.resolve(TEST_TOP_NOTIFICATION()) :
                            this.managers.filtersStorage.getChatlistUpdates(filterId);
                        promise.catch(() => undefined)
                            .then((chatlistUpdates) => {
                            if (this.filterId !== filterId || this.filtersRendered[filterId] !== filterRendered) {
                                return;
                            }
                            const length = chatlistUpdates ? chatlistUpdates.missing_peers.length : 0;
                            if (length) {
                                this.createTopNotification(filterRendered);
                                filterRendered.topNotificationData = {
                                    _: 'chatlistUpdates',
                                    chatlistUpdates
                                };
                                const topNotification = filterRendered.topNotification;
                                const tt = i18n('ChatsNew', [length]);
                                tt.classList.add('primary');
                                const t = i18n('ChatList.SharedFolder.Title', [tt]);
                                topNotification.title.replaceChildren(t);
                                topNotification.subtitle.replaceChildren(i18n('ChatList.SharedFolder.Subtitle'));
                            }
                            this.toggleTopNotification(filterRendered, !!length);
                        }).finally(() => {
                            fetching = false;
                        });
                    };
                    this.cancelChatlistUpdatesFetching = eachTimeout(this.fetchChatlistUpdates, () => {
                        const elapsedTime = Date.now() - updatedTime;
                        return updatePeriod - elapsedTime;
                    }, false);
                });
            }
            return promise;
        };
        rootScope.addEventListener('open_community_forum', ({communityId, childPeerId}) => {
            if(childPeerId && this.forumTab?.peerId === childPeerId) {
                this.toggleForumTab();
                return;
            }
            void this.toggleForumTabByPeerId(communityId.toPeerId(true), true, false);
        });
        this._onListLengthChange = () => {
            var _a;
            this.checkIfPlaceholderNeeded();
            if (this.filterId !== FOLDER_ID_ALL)
                return;
            // return;
            const chatList = this.chatList;
            const count = ((_a = this.xd) === null || _a === void 0 ? void 0 : _a.sortedList.itemsLength()) || 0;
            const parts = chatList.parentElement.parentElement;
            const bottom = chatList.parentElement.nextElementSibling;
            const hasContacts = !!bottom.childElementCount;
            if (count >= 10 || useChatListUnreadOnly()[0]()) {
                if (hasContacts) {
                    this.removeContactsPlaceholder();
                }
                return;
            }
            else if (hasContacts)
                return;
            parts.classList.add('with-contacts');
            const section = new SettingSection({
                name: 'Contacts',
                noDelimiter: true,
                fakeGradientDelimiter: true
            });
            section.container.classList.add('sidebar-left-contacts-section', 'hide');
            this.managers.appUsersManager.getContactsPeerIds(undefined, undefined, 'online').then((contacts) => {
                let ready = false;
                const onListLengthChange = () => {
                    if (ready) {
                        section.container.classList.toggle('hide', !sortedUserList.list.childElementCount);
                    }
                    this.updateContactsLength(true);
                };
                const sortedUserList = new SortedUserList({
                    avatarSize: 'abitbigger',
                    createChatListOptions: {
                        dialogSize: 48,
                        new: true
                    },
                    autonomous: false,
                    onListLengthChange,
                    managers: this.managers,
                    middleware: undefined
                });
                this.loadContacts = () => {
                    const pageCount = windowSize.height / 60 | 0;
                    const promise = filterAsync(contacts.splice(0, pageCount), this.verifyPeerIdForContacts);
                    promise.then((arr) => {
                        arr.forEach((peerId) => {
                            sortedUserList.add(peerId);
                        });
                    });
                    if (!contacts.length) {
                        this.loadContacts = undefined;
                    }
                };
                this.loadContacts();
                this.processContact = async(peerId) => {
                    if (peerId.isAnyChat()) {
                        return;
                    }
                    const good = await this.verifyPeerIdForContacts(peerId);
                    const added = sortedUserList.has(peerId);
                    if (!added && good)
                        sortedUserList.add(peerId);
                    else if (added && !good)
                        sortedUserList.delete(peerId);
                };
                const list = sortedUserList.list;
                list.classList.add('chatlist-new');
                this.setListClickListener({ list });
                section.content.append(list);
                ready = true;
                onListLengthChange();
            });
            bottom.append(section.container);
        };
        this.verifyPeerIdForContacts = async(peerId) => {
            const [isContact, dialog] = await Promise.all([
                this.managers.appPeersManager.isContact(peerId),
                this.managers.appMessagesManager.getDialogOnly(peerId)
            ]);
            return isContact && !dialog;
        };
    }
    start() {
        const managers = this.managers = getProxiedManagers();
        this.contextMenu = new DialogsContextMenu(managers);
        this.stateMiddlewareHelper = getMiddleware();
        this.lazyLoadQueue = new LazyLoadQueue(1, true);
        // this.onListLengthChange = debounce(this._onListLengthChange, 100, false, true);
        this.onListLengthChange = () => void this._onListLengthChange();
        const bottomPart = this.bottomPart = document.createElement('div');
        bottomPart.classList.add('connection-status-bottom');
        bottomPart.append(this.folders.container);
        // Single absolute overlay sitting above the chatlist (#folders-container) that hosts every
        // panel currently rendered there: pending suggestion, folder tabs scrollable, gradient.
        // The panels flow naturally inside; only the overlay itself is absolutely positioned, so a
        // new panel above the tabs just stacks instead of overlapping (see _leftSidebar.scss).
        this.foldersOverlay = document.createElement('div');
        this.foldersOverlay.classList.add('chatlist-overlay');
        bottomPart.prepend(this.foldersOverlay);
        this.listCover = document.createElement('div');
        this.listCover.classList.add('chatlist-cover');
        // Surface the overlay's live height to the parent so the chatlist below can leave matching
        // top padding — .folders-scrollable reads var(--chatlist-overlay-height) for its padding-top.
        new ResizeObserver((entries) => {
            var _a, _b, _c;
            const height = (_c = (_b = (_a = entries[0].borderBoxSize) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.blockSize) !== null && _c !== void 0 ? _c : entries[0].contentRect.height;
            bottomPart.style.setProperty('--chatlist-overlay-height', height + 'px');
        }).observe(this.foldersOverlay);
        const storiesListContainer = this.storiesListContainer = document.createElement('div');
        storiesListContainer.classList.add('stories-list');
        fillForumTabRegister();
        this.forumsTabs = new Map();
        this.forumsSlider = document.createElement('div');
        this.forumsSlider.classList.add('topics-slider');
        this.chatsContainer.parentElement.parentElement.append(this.forumsSlider);
        if (IS_TOUCH_SUPPORTED) {
            handleTabSwipe({
                element: this.folders.container,
                onSwipe: (xDiff) => {
                    const {selectedFolderIndex, folderItems, onClick} = foldersSource.getSnapshot();
                    const newIndex = clamp(xDiff < 0 ? selectedFolderIndex + 1 : selectedFolderIndex - 1, 0, folderItems.length - 1);
                    onClick?.(newIndex);
                },
                verifyTouchTarget: () => {
                    return !this.forumTab;
                }
            });
        }
        this.allChatsIntlElement = new I18n.IntlElement({
            key: 'FilterAllChatsShort'
        });
        rootScope.addEventListener('state_cleared', () => {
            this.setUnreadOnly(false);
            const clearCurrent = REAL_FOLDERS.has(this.filterId);
            this.xd.loadedDialogsAtLeastOnce = false;
            this.isFirstDialogsLoad = true;
            this.showFiltersPromise = undefined;
            if (clearCurrent) {
                this.xd.clear();
                this.onTabChange();
            }
            this.onStateLoaded(useAppState()[0]);
        });
        let scrollableContext;
        const element = FoldersTabs({
            scrollableProps: {
                class: 'folders-tabs-scrollable hide',
                ref: (ref) => {
                    this.folders.menuScrollContainer = ref;
                    this.onRef(scrollableContext);
                },
                scrollableProps: {
                    contextRef: (ref) => scrollableContext = ref
                }
            },
            menuProps: {
                id: 'folders-tabs',
                ref: (ref) => {
                    this.folders.menu = ref;
                }
            },
            gradientProps: {
                className: 'folders-tabs-gradient',
                color: 'surface',
                smaller: true,
                ref: (ref) => {
                    this.folders.menuGradient = ref;
                    ref.classList.add('hide');
                }
            }
        });
        this.foldersOverlay.append(element);
        // * under the folder tabs, the last thing over the list
        const unreadOnlyBarContainer = this.unreadOnlyBarContainer = document.createElement('div');
        this.foldersOverlay.append(unreadOnlyBarContainer);
        renderUnreadOnlyBar(unreadOnlyBarContainer, {
            shown: this.unreadOnlyBarShown[0],
            onShowAll: () => this.showAllChatsFrom(unreadOnlyBarContainer)
        });
        const [appState] = useAppState();
        const [appSettings, setAppSettings] = useAppSettings();
        // * it should've had a better place :(
        appMediaPlaybackController.setPlaybackParams(appSettings.playbackParams);
        // Persist the normalized params back once — `setPlaybackParams` clamps a stale >1
        // `volume` to [0, 1] and migrates the excess into the voice-only `boost`, so this
        // rewrites a corrupted stored value (e.g. volume: 1.04) instead of waiting for a change.
        setAppSettings('playbackParams', appMediaPlaybackController.getPlaybackParams());
        appMediaPlaybackController.addEventListener('playbackParams', (params) => {
            setAppSettings('playbackParams', params);
        });
        mediaSizes.addEventListener('resize', () => {
            this.changeFiltersAllChatsKey();
        });
        this.chatsContainer.append(bottomPart);
        setTimeout(() => {
            lottieLoader.loadLottieWorkers();
        }, 200);
        PopupElement.MANAGERS = rootScope.managers = managers;
        appDownloadManager.construct(managers);
        appDownloadManager.showPollCancelConfirmation = (randomId) => this.showPollCancelConfirmation(randomId);
        appSidebarLeft.construct(managers);
        appSidebarRight.construct(managers);
        groupCallsController.construct(managers);
        callsController.construct(managers);
        appImManager.construct(managers);
        if (IS_LIVE_STREAM_SUPPORTED)
            rtmpCallsController.construct(managers);
        new ConnectionStatusComponent().construct(managers, this.chatsContainer, appSidebarLeft.inputSearch);
        // start
        this.xd = this.xds[this.filterId];
        appSidebarLeft.onCollapsedChange();
        this.onStateLoaded(appState);
    }
    onRef(scrollableContext) {
        this.setFilterId(FOLDER_ID_ALL);
        this.addFilter({
            id: FOLDER_ID_ALL,
            title: { _: 'textWithEntities', text: '', entities: [] },
            localId: FOLDER_ID_ALL
        });
        const {setSelectedFolderId, setOnClick} = foldersSource;
        const selectFolderByIndex = async(index) => {
            var _a, _b;
            const {folderItems} = foldersSource.getSnapshot();
            const id = (_b = (_a = folderItems[index]) === null || _a === void 0 ? void 0 : _a.filter.id) !== null && _b !== void 0 ? _b : FOLDER_ID_ALL;
            const wasFilterId = this.filterId;
            if(!(await this.canOpenFolder(id))) {
                return false;
            }
            if (!IS_MOBILE_SAFARI) {
                if (index) {
                    if (!this.filtersNavigationItem) {
                        this.filtersNavigationItem = {
                            type: 'filters',
                            onPop: () => {
                                foldersSource.getSnapshot().onClick?.(0);
                                this.filtersNavigationItem = undefined;
                            }
                        };
                        appNavigationController.spliceItems(1, 0, this.filtersNavigationItem);
                    }
                }
                else if (this.filtersNavigationItem) {
                    appNavigationController.removeItem(this.filtersNavigationItem);
                    this.filtersNavigationItem = undefined;
                }
            }
            if (wasFilterId === id) {
                this.ensureFolderView(id);
                fastSmoothScrollToStart(this.xds[id].scrollable.container, 'y');
                return;
            }
            setSelectedFolderId(id);
            this.pinnedTransitionFolderId = wasFilterId;
            this.ensureFolderView(id);
            this.syncFolderContainersOrder();
            const targetXd = this.xds[id];
            if(id !== FOLDER_ID_ALL && !(targetXd?.loadedDialogsAtLeastOnce && targetXd.sortedList.itemsLength() > 0)) {
                targetXd.clear();
            }
            const promise = this.setFilterIdAndChangeTab(id);
            if (wasFilterId !== -1) {
                return promise;
            }
        };
        this.foldersOverlay.append(this.folders.menuScrollContainer);
        const selectTab = horizontalMenuObjArgs({
            tabs: this.folders.menu,
            content: this.folders.container,
            onClick: selectFolderByIndex,
            onTransitionEnd: () => {
                for (const folderId in this.xds) {
                    const numericId = +folderId;
                    if (numericId !== this.filterId && numericId !== FOLDER_ID_ARCHIVE && numericId !== FOLDER_ID_ALL) {
                        this.xds[folderId].clear();
                    }
                }
                this.pinnedTransitionFolderId = undefined;
                this.evictFolderViews();
            },
            scrollableX: scrollableContext,
            onChange: ({ element, active }) => {
                const renderer = element === null || element === void 0 ? void 0 : element.querySelector('custom-emoji-renderer-element');
                renderer === null || renderer === void 0 ? void 0 : renderer.setTextColor(getFolderTitleTextColor(active));
            }
        });
        setOnClick(() => selectTab);
        createFolderContextMenu({
            appSidebarLeft,
            appDialogsManager: this,
            AppChatFoldersTab,
            AppEditFolderTab,
            managers: this.managers,
            className: 'menu-horizontal-div-item',
            listenTo: this.folders.menu
        });
    }
    /**
     * Shows only unread chats, or every chat again - of the open folder, or of `filterId`, which is
     * then opened. A chat read while only unread ones are shown stays until the list is built again
     */
    async setUnreadOnly(value, filterId = this.filterId) {
        const [unreadOnly, setUnreadOnly] = useChatListUnreadOnly();
        if(unreadOnly() === value && filterId === this.filterId) {
            return;
        }
        if(filterId !== this.filterId && !(await this.canOpenFolder(filterId))) {
            return;
        }
        const opensFolder = filterId !== this.filterId;
        if(unreadOnly() === value && !opensFolder) {
            return;
        }
        const generation = ++this.listRefillGeneration;
        setUnreadOnly(value);
        this.selection?.cancelSelection();
        // * a list that is not on screen is built again when it is opened. The archive is never filtered
        for(const id in this.xds) {
            if(+id !== FOLDER_ID_ARCHIVE && this.xds[id] !== this.xd) {
                this.xds[id].clear();
            }
        }
        if(!opensFolder && this.filterId !== FOLDER_ID_ARCHIVE) {
            void this.refillListFaded(this.xd, value, generation);
            return;
        }
        if(opensFolder) {
            const leaving = this.xd.scrollable.container;
            leaving.style.paddingTop = getComputedStyle(leaving).paddingTop;
            const {folderItems, onClick} = foldersSource.getSnapshot();
            onClick?.(folderItems.findIndex((item) => item.filter.id === filterId));
        }
        const [isBarShown, setBarShown] = this.unreadOnlyBarShown;
        const barComes = value && !isBarShown() && liteMode.isAvailable('animations');
        setBarShown(value);
        this.endListRefill();
        if(barComes) {
            this.fadeForRefill([[this.unreadOnlyBarContainer, 1]], 200);
        }
    }
    async canOpenFolder(filterId) {
        const available = this.filterId === -1 ||
            REAL_FOLDERS.has(filterId) ||
            ((await rootScope.managers.filtersStorage.isFilterIdAvailable(filterId)) ?? true);
        if(!available) {
            showLimitPopup('folders');
            return false;
        }
        return appSidebarLeft.closeEverythingInsideNaturally();
    }
    async refillListFaded(xd, unreadOnly, generation) {
        const [isBarShown, setBarShown] = this.unreadOnlyBarShown;
        const bar = this.unreadOnlyBarContainer;
        const cover = this.listCover;
        if(!liteMode.isAvailable('animations')) {
            this.endListRefill();
            setBarShown(unreadOnly);
            await this.rebuildList(xd, generation);
            return;
        }
        if(!cover.isConnected) {
            this.bottomPart.append(cover);
        }
        const fadingOut = this.fadeForRefill(isBarShown() ? [[cover, 1], [bar, unreadOnly ? 1 : 0]] : [[cover, 1]], 150);
        try {
            await Promise.all(fadingOut.map((animation) => animation.finished));
        } catch{
            return;
        }
        if(unreadOnly && !isBarShown()) {
            this.fadeForRefill([[cover, 1], [bar, 0]], 0);
        }
        setBarShown(unreadOnly);
        if(this.xd !== xd) {
            this.endListRefill();
            return;
        }
        await this.rebuildList(xd, generation);
        if(generation !== this.listRefillGeneration) {
            return;
        }
        await doubleRaf();
        if(generation !== this.listRefillGeneration) {
            return;
        }
        const fadingIn = this.fadeForRefill(unreadOnly ? [[cover, 0], [bar, 1]] : [[cover, 0]], 200);
        try {
            await Promise.all(fadingIn.map((animation) => animation.finished));
        } catch{
            return;
        }
        if(generation === this.listRefillGeneration) {
            this.endListRefill();
        }
    }
    async rebuildList(xd, generation) {
        let isLoaded = false;
        const loading = xd.fullReset()?.then(() => isLoaded = true, () => isLoaded = true);
        const isSlow = await Promise.race([
            loading?.then(() => false),
            pause(200).then(() => true)
        ]);
        if(isSlow && !isLoaded && generation === this.listRefillGeneration) {
            xd.loadedDialogsAtLeastOnce = false;
            xd.checkForDialogsPlaceholder();
        }
    }
    endListRefill() {
        this.listCover.remove();
        this.fadeForRefill([], 0);
    }
    fadeForRefill(targets, duration) {
        const fading = new Set(this.listRefillAnimations.map((animation) => animation.effect.target));
        const from = targets.map(([element, to]) => fading.has(element) ? +getComputedStyle(element).opacity : 1 - to);
        this.listRefillAnimations.forEach((animation) => animation.cancel());
        return this.listRefillAnimations = targets.map(([element, to], idx) => element.animate(
            [{opacity: from[idx]}, {opacity: to}],
            {duration, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: to ? 'none' : 'forwards'}
        ));
    }
    showAllChatsFrom(control) {
        const hadFocus = Modes.a11y && control.contains(document.activeElement);
        this.setUnreadOnly(false);
        if(!hadFocus) {
            return;
        }
        const folders = document.querySelectorAll('#folders-tabs .menu-horizontal-div-item.active, .folders-sidebar__folder-item--selected');
        (Array.from(folders).find((element) => element.offsetParent) || this.xd.scrollable.container).focus();
    }
    _renderStories() {
        this.chatsContainer.parentElement.parentElement.firstElementChild.after(this.storiesListContainer);
        return StoriesList({
            foldInto: document.querySelector('.item-main .input-search input'),
            setScrolledOn: this.chatsContainer,
            getScrollable: () => this.xd.scrollable.container,
            listenWheelOn: this.bottomPart,
            offsetX: -1,
            resizeCallback: (callback) => {
                this.resizeStoriesList = callback;
            },
            onExpand: () => {
                const container = this.xd.scrollable.container;
                container.classList.add('scrolled-start');
                fastSmoothScrollToStart(container, 'y');
            }
        });
    }
    renderStories() {
        const storiesList = this._renderStories();
        this.storiesListContainer.replaceChildren(storiesList);
        this.disposeStories = () => {
            storiesList.destroy?.();
        };
    }
    get chatList() {
        return this.xd.sortedList.list;
    }
    setFilterId(filterId) {
        this.filterId = filterId;
    }
    async setFilterIdAndChangeTab(filterId) {
        this.setFilterId(filterId);
        return this.onTabChange();
    }
    initListeners() {
        const pendingForumUnreadIds = new Set();
        let forumUnreadRaf = 0;
        const flushForumUnread = () => {
            forumUnreadRaf = 0;
            const ids = Array.from(pendingForumUnreadIds);
            pendingForumUnreadIds.clear();
            for(const folderId of ids) {
                const dialogElement = this.xd?.getDialogElement(folderId);
                if(!dialogElement) {
                    continue;
                }
                const cachedDialog = getDialog(folderId);
                if(cachedDialog) {
                    this.setUnreadMessagesN({
                        dialog: cachedDialog,
                        dialogElement
                    });
                } else {
                    void this.managers.dialogsStorage.getDialogOnly(folderId).then((dialog) => {
                        if(dialog) {
                            this.setUnreadMessagesN({dialog, dialogElement});
                        }
                    });
                }
            }
        };
        rootScope.addEventListener('folder_unread', (folder) => {
            if(folder.id < 0) {
                if(!this.xd?.getDialogElement(folder.id)) {
                    return;
                }
                pendingForumUnreadIds.add(folder.id);
                if(!forumUnreadRaf) {
                    forumUnreadRaf = typeof requestAnimationFrame === 'function' ?
                        requestAnimationFrame(flushForumUnread) :
                        setTimeout(flushForumUnread, 0);
                }
            }
        });
        let lazyUnlockTimer;
        const unlockLazyLoadQueue = () => {
            clearTimeout(lazyUnlockTimer);
            lazyUnlockTimer = undefined;
            this.lazyLoadQueue?.unlock();
        };
        appImManager.addEventListener('peer_changing', () => {
            if(!this.lazyLoadQueue) {
                return;
            }
            this.lazyLoadQueue.lock();
            clearTimeout(lazyUnlockTimer);
            lazyUnlockTimer = setTimeout(unlockLazyLoadQueue, 1500);
        });
        rootScope.addEventListener('contacts_update', (userId) => {
            var _a;
            (_a = this.processContact) === null || _a === void 0 ? void 0 : _a.call(this, userId.toPeerId());
        });
        appImManager.addEventListener('peer_changed', ({ peerId, threadId, monoforumThreadId, isForum }) => {
            var _a, _b, _c;
            const options = {
                peerId,
                monoforumThreadId,
                threadId: isForum || rootScope.myId ? threadId : undefined
            };
            const getOptionsForElement = (element) => {
                var _a, _b, _c, _d;
                const elementThreadId = +((_a = element === null || element === void 0 ? void 0 : element.dataset) === null || _a === void 0 ? void 0 : _a.threadId) || undefined;
                const elementPeerId = (_c = (_b = element === null || element === void 0 ? void 0 : element.dataset) === null || _b === void 0 ? void 0 : _b.peerId) === null || _c === void 0 ? void 0 : _c.toPeerId();
                const monoforumParentPeerId = +((_d = element === null || element === void 0 ? void 0 : element.dataset) === null || _d === void 0 ? void 0 : _d.monoforumParentPeerId) || undefined;
                return {
                    peerId: monoforumParentPeerId || elementPeerId,
                    threadId: elementThreadId,
                    monoforumThreadId: monoforumParentPeerId ? elementPeerId : undefined
                };
            };
            for (const element of this.lastActiveElements) {
                if (!appImManager.isSamePeer(getOptionsForElement(element), options)) {
                    this.setDialogActive(element, false);
                }
            }
            const dialogElements = [
                (_a = this.xd) === null || _a === void 0 ? void 0 : _a.getDialogElement(peerId),
                (_c = (_b = this.forumTab) === null || _b === void 0 ? void 0 : _b.xd) === null || _c === void 0 ? void 0 : _c.getDialogElement(threadId || monoforumThreadId || peerId)
            ].filter(Boolean);
            dialogElements.forEach(dialogElement => {
                var _a;
                const element = (_a = dialogElement === null || dialogElement === void 0 ? void 0 : dialogElement.dom) === null || _a === void 0 ? void 0 : _a.listEl;
                if (!element)
                    return;
                const optionsForElement = getOptionsForElement(element);
                if (appImManager.isSamePeer(optionsForElement, options) ||
                    apiManagerProxy.isBotforum(optionsForElement.peerId) && optionsForElement.peerId === options.peerId) {
                    this.setDialogActive(element, true);
                }
            });
            if(this.lazyLoadQueue) {
                clearTimeout(lazyUnlockTimer);
                lazyUnlockTimer = setTimeout(unlockLazyLoadQueue, 250);
            }
            // this.log('peer_changed total time:', performance.now() - perf);
        });
        rootScope.addEventListener('filter_update', async(filter) => {
            if (REAL_FOLDERS.has(filter.id)) {
                return;
            }
            if (!this.filtersRendered[filter.id]) {
                this.addFilter(filter);
            } else {
                this.filtersRendered[filter.id].filter = filter;
            }
        });
        rootScope.addEventListener('filter_delete', (filter) => {
            const elements = this.filtersRendered[filter.id];
            if (!elements)
                return;
            elements.container.remove();
            this.destroyFolderView(filter.id, {replaceWithPlaceholder: false});
            delete this.filtersRendered[filter.id];
            this.onFiltersLengthChange();
        });
        rootScope.addEventListener('filter_order', async(order) => {
            order = order.slice();
            indexOfAndSplice(order, FOLDER_ID_ARCHIVE);
            const r = await Promise.all(order.map(async(filterId) => {
                const [indexKey, filter] = await Promise.all([
                    this.managers.dialogsStorage.getDialogIndexKeyByFilterId(filterId),
                    this.managers.filtersStorage.getFilter(filterId)
                ]);
                return { indexKey, filter };
            }));
            order.forEach((filterId, idx) => {
                const { indexKey, filter } = r[idx];
                const renderedFilter = this.filtersRendered[filterId];
                if(!renderedFilter) {
                    return;
                }
                renderedFilter.filter = filter;
                this.xds[filterId]?.setIndexKey(indexKey);
            });
            this.syncFolderContainersOrder();
        });
    }
    getTextColor(active) {
        return active ? 'white' : 'secondary-text-color';
    }
    getPrimaryColor(active) {
        return active ? 'white' : 'primary-color';
    }
    setDialogActiveStatus(listEl, active) {
        listEl.classList.toggle('active', active);
        const customEmojiRenderers = listEl.querySelectorAll('.custom-emoji-renderer');
        customEmojiRenderers.forEach((customEmojiRenderer) => {
            customEmojiRenderer.setTextColor(this.getTextColor(active));
        });
        const dom = listEl.dialogDom;
        if (dom === null || dom === void 0 ? void 0 : dom.titleWrapOptions) {
            dom.titleWrapOptions.textColor = this.getTextColor(active);
        }
        changeTitleEmojiColor(listEl, this.getPrimaryColor(active));
        // the subtitle's text spoilers are painted on a canvas — CSS can't recolor them
        DotRenderer.setInlineSpoilersTextColor(listEl, this.getTextColor(active));
    }
    setDialogActive(listEl, active) {
        var _a;
        const dom = listEl.dialogDom;
        this.setDialogActiveStatus(listEl, active);
        listEl.classList.toggle('is-forum-open', ((_a = this.forumTab) === null || _a === void 0 ? void 0 : _a.peerId) === listEl.dataset.peerId.toPeerId() &&
            !listEl.dataset.threadId &&
            !listEl.dataset.isAllChats);
        if (active) {
            this.lastActiveElements.add(listEl);
        }
        else {
            this.lastActiveElements.delete(listEl);
        }
        if (dom === null || dom === void 0 ? void 0 : dom.callIcon) {
            dom.callIcon.setActive(active);
        }
    }
    async onStateLoaded(state) {
        var _a;
        this.stateMiddlewareHelper.clean();
        const middleware = this.stateMiddlewareHelper.get();
        const filtersArr = state.filtersArr;
        const haveFilters = filtersArr.length > REAL_FOLDERS.size;
        // const filter = filtersArr.find((filter) => filter.id !== FOLDER_ID_ARCHIVE);
        (_a = this.disposeStories) === null || _a === void 0 ? void 0 : _a.call(this);
        this.disposeStories =
            this.resizeStoriesList =
                undefined;
        const {onClick} = foldersSource.getSnapshot();
        const {hydrateFilters} = foldersSource;
        const addFilters = async(filters) => {
            for (const filter of filters) {
                this.addFilter(filter);
            }
            await hydrateFilters(filters);
        };
        let addFiltersPromise;
        if (haveFilters) {
            await addFilters(filtersArr);
        }
        else {
            addFiltersPromise = this.managers.filtersStorage.getDialogFilters().then(addFilters);
        }
        this.doNotRenderChatList = true;
        this.isFirstDialogsLoad = true;
        const wrapPromiseWithMiddleware = middlewarePromise(middleware);
        try {
            this.xd.preloadDialogs();
        }
        catch (err) {
        }
        // show the placeholder before the filters, and then will reset to the default tab again
        if (!haveFilters) {
            onClick(0, false);
        }
        addFiltersPromise && (await wrapPromiseWithMiddleware(addFiltersPromise));
        this.renderStories();
        this.doNotRenderChatList = undefined;
        this.filterId = -1;
        onClick(0, false);
        if (!this.initedListeners) {
            this.initListeners();
            this.initedListeners = true;
        }
        haveFilters && this.showFiltersPromise && (await wrapPromiseWithMiddleware(this.showFiltersPromise));
        this.managers.appNotificationsManager.getNotifyPeerTypeSettings().then((settings) => {
            this.notifyPeerTypeSettings = normalizeNotifyPeerTypeSettings(settings, this.notifyPeerTypeSettings);
        }, noop);
        rootScope.addEventListener('notify_peer_type_settings', ({key, settings} = {}) => {
            if(key && settings) {
                this.notifyPeerTypeSettings = {
                    ...(this.notifyPeerTypeSettings || {}),
                    [key]: settings
                };
            }
        });
        // await (await m(loadDialogsPromise)).renderPromise.catch(noop);
        this.managers.appMessagesManager.fillConversations();
        if (!this.suggestionContainer) {
            this.suggestionContainer = document.createElement('div');
            this.foldersOverlay.prepend(this.suggestionContainer);
            renderPendingSuggestion(this.suggestionContainer);
        }
        if (!this.authorizationContainer) {
            this.authorizationContainer = document.createElement('div');
            this.foldersOverlay.prepend(this.authorizationContainer);
            renderNewAuthorization(this.authorizationContainer);
        }
    }
    l(filter) {
        const xd = this.xds[filter.id] = new AutonomousDialogList({ filterId: filter.id, appDialogsManager: this });
        const { scrollable, list } = xd.generateScrollable(filter);
        this.setListClickListener({ list, onFound: null, withContext: true, withArchiveContext: filter.id === FOLDER_ID_ALL });
        return { ul: list, xd, scrollable };
    }
    createTopNotification(filterRendered) {
        if (filterRendered.topNotification)
            return;
        const topNotificationContainer = filterRendered.topNotificationContainer = document.createElement('div');
        topNotificationContainer.classList.add('chatlist-top-notification-container');
        const topNotification = filterRendered.topNotification = new Row({
            title: true,
            subtitle: true,
            clickable: async() => {
                const data = filterRendered.topNotificationData;
                if (data._ === 'chatlistUpdates') {
                    PopupElement.createPopup(PopupSharedFolderInvite, {
                        chatlistInvite: Object.assign(Object.assign({}, data.chatlistUpdates), { already_peers: [], _: 'chatlists.chatlistInviteAlready', filter_id: filterRendered.id }),
                        updating: true
                    });
                }
            },
            contextMenu: {
                buttons: [{
                        icon: 'hide',
                        text: 'HideAboveTheList',
                        onClick: () => {
                            this.managers.filtersStorage.hideChatlistUpdates(filterRendered.id).then(() => {
                                var _a;
                                if (this.filterId === filterRendered.id) {
                                    (_a = this.fetchChatlistUpdates) === null || _a === void 0 ? void 0 : _a.call(this);
                                }
                            });
                        },
                        verify: () => { var _a; return ((_a = filterRendered.topNotificationData) === null || _a === void 0 ? void 0 : _a._) === 'chatlistUpdates'; }
                    }]
            },
            icon: 'next'
        });
        topNotification.container.classList.add('chatlist-top-notification');
        topNotificationContainer.append(topNotification.container);
    }
    toggleTopNotification(filterRendered, forwards) {
        if (!forwards && !filterRendered.topNotification) {
            return;
        }
        let isMounted = true;
        if (forwards) {
            isMounted = !!filterRendered.topNotificationContainer.parentElement;
            if (!isMounted) {
                filterRendered.scrollable.prepend(filterRendered.topNotificationContainer);
            }
        }
        SetTransition({
            element: filterRendered.topNotificationContainer,
            className: 'is-visible',
            duration: 250,
            forwards,
            useRafs: isMounted ? 0 : 2,
            onTransitionEnd: forwards ? undefined : () => {
                filterRendered.topNotificationContainer.remove();
                filterRendered.topNotification =
                    filterRendered.topNotificationContainer =
                        filterRendered.topNotificationData = undefined;
            }
        });
    }
    createFolderPlaceholder(id) {
        const placeholder = document.createElement('div');
        placeholder.classList.add('tabs-tab', 'chatlist-parts', 'folders-scrollable');
        placeholder.dataset.folderPlaceholder = '' + id;
        return placeholder;
    }
    ensureFolderView(filterId) {
        if(filterId === FOLDER_ID_ARCHIVE) {
            return this.xds[filterId];
        }
        if(this.xds[filterId]) {
            this.folderViewCache.touch(filterId);
            return this.xds[filterId];
        }
        const renderedFilter = this.filtersRendered[filterId];
        if(!renderedFilter) {
            return undefined;
        }
        const filter = renderedFilter.filter || {id: filterId};
        const {ul, xd, scrollable} = this.l(filter);
        scrollable.container.classList.add('tabs-tab', 'chatlist-parts', 'folders-scrollable');
        scrollable.attachBorderListeners();
        if(renderedFilter.container?.classList.contains('active')) {
            scrollable.container.classList.add('active');
        }
        const top = document.createElement('div');
        top.classList.add('chatlist-top');
        const bottom = document.createElement('div');
        bottom.classList.add('chatlist-bottom');
        top.append(ul);
        scrollable.append(top, bottom);
        const div = scrollable.container;
        if(renderedFilter.container?.parentElement) {
            renderedFilter.container.replaceWith(div);
        } else if(this.folders.container) {
            positionElementByIndex(div, this.folders.container, filter.localId);
        }
        renderedFilter.container = div;
        renderedFilter.scrollable = scrollable;
        this.folderViewCache.set(filterId, xd);
        return xd;
    }
    destroyFolderView(filterId, {replaceWithPlaceholder = true} = {}) {
        this.folderViewCache.delete(filterId);
        const xd = this.xds[filterId];
        if(xd) {
            xd.destroy();
            delete this.xds[filterId];
        }
        const renderedFilter = this.filtersRendered[filterId];
        if(!renderedFilter) {
            return;
        }
        renderedFilter.topNotificationContainer?.remove();
        renderedFilter.topNotification =
            renderedFilter.topNotificationContainer =
                renderedFilter.topNotificationData = undefined;
        if(replaceWithPlaceholder) {
            const placeholder = this.createFolderPlaceholder(filterId);
            if(renderedFilter.container?.classList.contains('active')) {
                placeholder.classList.add('active');
            }
            if(renderedFilter.container?.parentElement) {
                renderedFilter.container.replaceWith(placeholder);
            }
            renderedFilter.container = placeholder;
            renderedFilter.scrollable = undefined;
        }
    }
    syncFolderContainersOrder() {
        const container = this.folders.container;
        if(!container) {
            return;
        }
        const ordered = Object.values(this.filtersRendered).sort((a, b) => {
            if(a.id === FOLDER_ID_ALL) return -1;
            if(b.id === FOLDER_ID_ALL) return 1;
            return (a.filter?.localId ?? 0) - (b.filter?.localId ?? 0);
        });
        ordered.forEach((renderedFilter, idx) => {
            if(renderedFilter.container) {
                positionElementByIndex(renderedFilter.container, container, idx);
            }
        });
    }
    evictFolderViews() {
        return this.folderViewCache.evict();
    }
    addFilter(filter) {
        const { id } = filter;
        if (id === FOLDER_ID_ARCHIVE) {
            return;
        }
        const renderedFilter = this.filtersRendered[id];
        if (renderedFilter) {
            renderedFilter.filter = filter;
            this.syncFolderContainersOrder();
            return;
        }
        const placeholder = this.createFolderPlaceholder(id);
        this.filtersRendered[id] = {
            id,
            filter,
            container: placeholder,
            scrollable: undefined
        };
        this.syncFolderContainersOrder();
        if(id === FOLDER_ID_ALL) {
            this.ensureFolderView(id);
        }
        this.onFiltersLengthChange();
    }
    changeFiltersAllChatsKey() {
        const scrollable = this.folders.menuScrollContainer.firstElementChild;
        const key = scrollable.scrollWidth > scrollable.clientWidth ? 'FilterAllChatsShort' : 'FilterAllChats';
        this.allChatsIntlElement.compareAndUpdate({ key });
    }
    onFiltersLengthChange() {
        let promise = this.showFiltersPromise;
        return promise !== null && promise !== void 0 ? promise : (promise = this.showFiltersPromise = pause(0).then(() => {
            if (this.showFiltersPromise !== promise) {
                return;
            }
            const length = Object.keys(this.filtersRendered).length;
            const show = length > 1;
            const wasShowing = !this.folders.menuScrollContainer.classList.contains('hide');
            if (show !== wasShowing) {
                this.folders.menuScrollContainer.classList.toggle('hide', !show);
                this.folders.menuGradient.classList.toggle('hide', !show);
                this.chatsContainer.classList.toggle('has-filters', show);
            }
            const [, setHasFolders] = useHasFolders();
            setHasFolders(show);
            this.changeFiltersAllChatsKey();
            this.showFiltersPromise = undefined;
        }));
    }
    generateEmptyPlaceholder(options) {
        const BASE_CLASS = 'empty-placeholder';
        const container = document.createElement('div');
        container.classList.add(BASE_CLASS, BASE_CLASS + '-' + options.classNameType);
        const header = document.createElement('div');
        header.classList.add(BASE_CLASS + '-header');
        _i18n(header, options.title);
        const subtitle = document.createElement('div');
        subtitle.classList.add(BASE_CLASS + '-subtitle');
        if (options.subtitle) {
            _i18n(subtitle, options.subtitle, options.subtitleArgs);
        }
        container.append(header, subtitle);
        return { container, header, subtitle };
    }
    checkIfPlaceholderNeeded() {
        if (this.filterId === FOLDER_ID_ARCHIVE) {
            return;
        }
        const chatList = this.chatList;
        const part = chatList.parentElement;
        let placeholderContainer = Array.from(part.children).find((el) => el.matches('.empty-placeholder'));
        // const needPlaceholder = this.xd.scrollable.loadedAll.bottom && !chatList.childElementCount || true;
        const needPlaceholder = !this.xd.sortedList.itemsLength();
        // chatList.style.display = 'none';
        const type = useChatListUnreadOnly()[0]() ?
            'unread' :
            this.filterId ? 'folder' : 'dialogs';
        // * the list may have switched between every chat and unread ones under its placeholder
        if(placeholderContainer && (!needPlaceholder || part.dataset.placeholderType !== type)) {
            part.classList.remove('with-placeholder');
            placeholderContainer.remove();
            placeholderContainer = undefined;
        }
        if(!needPlaceholder || placeholderContainer) {
            return;
        }
        let placeholder;
        if(type === 'dialogs') {
            placeholder = this.generateEmptyPlaceholder({
                title: 'ChatList.Main.EmptyPlaceholder.Title',
                classNameType: type
            });
            placeholderContainer = placeholder.container;
            const img = document.createElement('img');
            img.classList.add('empty-placeholder-dialogs-icon');
            this.emptyDialogsPlaceholderSubtitle = new I18n.IntlElement({
                element: placeholder.subtitle
            });
            Promise.all([
                this.updateContactsLength(false),
                renderImageFromUrlPromise(img, 'assets/img/EmptyChats.svg'),
                fastRafPromise()
            ]).then(([usersLength]) => {
                placeholderContainer.classList.add('visible');
                part.classList.toggle('has-contacts', !!usersLength);
            });
            placeholderContainer.prepend(img);
        }
        else {
            const isUnread = type === 'unread';
            placeholder = this.generateEmptyPlaceholder({
                title: isUnread ? 'ChatList.UnreadOnly.Empty' : 'FilterNoChatsToDisplay',
                subtitle: isUnread ? 'ChatList.UnreadOnly.EmptyInfo' : 'FilterNoChatsToDisplayInfo',
                classNameType: 'folder'
            });
            placeholderContainer = placeholder.container;
            const div = document.createElement('div');
            const emoji = '📂';
            const size = 128;
            wrapStickerEmoji({
                div,
                emoji: emoji,
                width: size,
                height: size
            });
            placeholderContainer.prepend(div);
            const button = Button('btn-primary btn-color-primary btn-control', isUnread ? {
                text: 'ChatList.ShowAllChats'
            } : {
                text: 'FilterHeaderEdit',
                icon: 'settings'
            });
            attachClickEvent(button, isUnread ? () => this.showAllChatsFrom(button) : async() => {
                const filter = await this.managers.filtersStorage.getFilter(this.filterId);
                appSidebarLeft.createTab(AppEditFolderTab).open(Object.assign(Object.assign({}, AppEditFolderTab.getInitArgs()), { initFilter: filter }));
            });
            placeholderContainer.append(button);
        }
        part.append(placeholderContainer);
        part.classList.add('with-placeholder');
        part.dataset.placeholderType = type;
    }
    updateContactsLength(updatePartClassName) {
        var _a;
        return (_a = this.updateContactsLengthPromise) !== null && _a !== void 0 ? _a : (this.updateContactsLengthPromise = this.managers.appUsersManager.getContacts().then((users) => {
            const subtitle = this.emptyDialogsPlaceholderSubtitle;
            if (subtitle) {
                let key, args;
                if (users.length /*  && false */) {
                    key = 'ChatList.Main.EmptyPlaceholder.Subtitle';
                    args = [i18n('Contacts.Count', [users.length])];
                }
                else {
                    key = 'ChatList.Main.EmptyPlaceholder.SubtitleNoContacts';
                    args = [];
                }
                subtitle.compareAndUpdate({
                    key,
                    args
                });
            }
            if (updatePartClassName) {
                const chatList = this.chatList;
                const part = chatList.parentElement;
                part.classList.toggle('has-contacts', !!users.length);
            }
            this.updateContactsLengthPromise = undefined;
            return users.length;
        }));
    }
    removeContactsPlaceholder() {
        const chatList = this.chatList;
        const parts = chatList.parentElement.parentElement;
        const bottom = chatList.parentElement.nextElementSibling;
        parts.classList.remove('with-contacts');
        bottom.replaceChildren();
        this.loadContacts = undefined;
        this.processContact = undefined;
    }
    async toggleForumTab(newTab, hideTab = this.forumTab) {
        var _a, _b, _c;
        if (!hideTab && !newTab) {
            return;
        }
        if (hideTab) {
            (_a = this.xd.getListElement(hideTab.peerId)) === null || _a === void 0 ? void 0 : _a.classList.remove('is-forum-open');
        }
        if (hideTab === newTab) {
            newTab = undefined;
        }
        if (newTab) {
            appSidebarLeft.closeSearch();
        }
        hideTab === null || hideTab === void 0 ? void 0 : hideTab.toggle(false);
        const promise = newTab === null || newTab === void 0 ? void 0 : newTab.toggle(true);
        if (hideTab === this.forumTab) {
            this.forumTab = newTab;
            (_b = this.onSomeDrawerToggle) === null || _b === void 0 ? void 0 : _b.call(this);
        }
        if (newTab) {
            (_c = this.xd.getListElement(newTab.peerId)) === null || _c === void 0 ? void 0 : _c.classList.add('is-forum-open');
            appImManager.selectTab(APP_TABS.CHATLIST);
        }
        if (promise) {
            await promise;
        }
        if (newTab && !this.forumNavigationItem) {
            this.forumNavigationItem = {
                type: 'forum',
                onPop: () => {
                    this.forumNavigationItem = undefined;
                    this.toggleForumTab();
                }
            };
            appNavigationController.pushItem(this.forumNavigationItem);
        }
        else if (!newTab && this.forumNavigationItem) {
            appNavigationController.removeItem(this.forumNavigationItem);
            this.forumNavigationItem = undefined;
        }
        const forwards = !!newTab;
        const useRafs = promise ? 2 : undefined;
        this.xd.toggleAvatarUnreadBadges(forwards, useRafs);
        this.transitionDrawersParent(forwards, useRafs);
    }
    transitionDrawersParent(forwards, useRafs) {
        const deferred = deferredPromise();
        const duration = 300;
        SetTransition({
            element: appSidebarLeft.sidebarEl,
            className: 'is-forum-visible',
            duration,
            forwards,
            useRafs,
            onTransitionEnd: () => {
                deferred.resolve();
            }
        });
        dispatchHeavyAnimationEvent(deferred, duration).then(() => deferred.resolve());
    }
    hasForumOpenFor(peerId) {
        return !!this.forumsTabs.get(peerId);
    }
    toggleForumTabByPeerId(peerId, show, asInnerIfAsMessages, ForumTabConstructorOverride) {
        const previousPromise = this.forumTabByPeerIdPromises.get(peerId);
        const run = () => this.toggleForumTabByPeerIdInternal(peerId, show, asInnerIfAsMessages, ForumTabConstructorOverride);
        const promise = previousPromise ?
            previousPromise.then(run, run) :
            run();
        this.forumTabByPeerIdPromises.set(peerId, promise);
        const cleanup = () => {
            if (this.forumTabByPeerIdPromises.get(peerId) === promise) {
                this.forumTabByPeerIdPromises.delete(peerId);
            }
        };
        promise.then(cleanup, cleanup);
        return promise;
    }
    async toggleForumTabByPeerIdInternal(peerId, show, asInnerIfAsMessages, ForumTabConstructorOverride) {
        var _a;
        if (peerId === rootScope.myId) {
            const tab = appSidebarLeft.getTab(AppSharedMediaTab);
            if (show === true || (show === undefined && !tab)) {
                AppSharedMediaTab.open(appSidebarLeft, peerId, true);
            }
            else {
                if ((tab === null || tab === void 0 ? void 0 : tab.peerId) === peerId) {
                    tab.close();
                }
                appImManager.setPeer({ peerId });
            }
            return;
        }
        const { managers } = this;
        const chat = !peerId.isUser() ?
            apiManagerProxy.getChat(peerId.toChatId()) :
            undefined;
        const community = isCommunityChat(chat) ? chat : undefined;
        const isCommunity = !!community;
        const canOpenCommunity = (community === null || community === void 0 ? void 0 : community._) === 'communityForbidden' ||
            ((community === null || community === void 0 ? void 0 : community._) === 'community' &&
                !community.pFlags.left);
        let ForumTabConstructor = ForumTabConstructorOverride;
        if (!ForumTabConstructor) {
            if (canOpenCommunity) {
                ({ CommunityForumTab: ForumTabConstructor } = await import('@components/forumTab/communityForumTab'));
            }
            else {
                ForumTabConstructor = ForumTab.register.getEntry(peerId);
            }
        }
        if (!ForumTabConstructor)
            return;
        const dialog = await managers.dialogsStorage.getDialogOnly(peerId);
        const viewAsMessages = dialog && !!dialog.pFlags.view_forum_as_messages;
        if (viewAsMessages) {
            const isSamePeer = ((_a = appImManager.chat) === null || _a === void 0 ? void 0 : _a.peerId) === peerId;
            appImManager[isSamePeer || !asInnerIfAsMessages ? 'setPeer' : 'setInnerPeer']({
                type: ChatType.Chat,
                peerId
            });
            return;
        }
        const history = appSidebarLeft.getHistory();
        const lastTab = history[history.length - 1];
        let forumTab;
        const asNavigationTab = shouldOpenForumAsNavigationTab({
            hasNavigationHistory: !!lastTab,
            isCommunity,
            isNarrowScreen: mediaSizes.isLessThanFloatingLeftSidebar
        });
        if (asNavigationTab) {
            const isSameTab = lastTab instanceof ForumTab &&
                lastTab.peerId === peerId;
            const existingTab = findForumTabByPeerId(history, peerId);
            if (show === false) {
                if (isSameTab) {
                    lastTab.close();
                }
                return;
            }
            if (isSameTab) {
                appSidebarLeft.closeSearch();
                if (show) {
                    shake(lastTab.container);
                }
                return;
            }
            if (existingTab) {
                if (!(await appSidebarLeft.closeTabsUntilTab(existingTab))) {
                    return;
                }
                appSidebarLeft.closeSearch();
                return;
            }
            forumTab = appSidebarLeft.createTab(ForumTabConstructor);
            appSidebarLeft.closeSearch();
            const openPromise = forumTab.open({ peerId, managers });
            if (isCommunity && mediaSizes.isLessThanFloatingLeftSidebar) {
                appImManager.selectTab(APP_TABS.CHATLIST);
            }
            await openPromise;
            return;
        }
        forumTab = this.forumsTabs.get(peerId);
        const isSameTab = this.forumTab && this.forumTab === forumTab;
        show !== null && show !== void 0 ? show : (show = !isSameTab);
        if (show === isSameTab) {
            if (show) {
                appSidebarLeft.closeSearch();
                shake(forumTab.container);
            }
            return;
        }
        if (show && !forumTab) {
            forumTab = new ForumTabConstructor(undefined);
            forumTab.init({ peerId, managers });
            this.forumsTabs.set(peerId, forumTab);
            this.forumsSlider.append(forumTab.container);
            forumTab.managers = this.managers;
            forumTab.eventListener.addEventListener('destroy', () => {
                this.forumsTabs.delete(peerId);
            });
        }
        return this.toggleForumTab(forumTab);
    }
    openDialogInNewTab(element) {
        const peerId = element.dataset.peerId.toPeerId();
        const lastMsgId = +element.dataset.mid || undefined;
        const threadId = +element.dataset.threadId || undefined;
        const params = new URLSearchParams();
        params.set('p', '' + peerId);
        const communityId = +element.dataset.communityId || undefined;
        if (communityId && peerId === communityId.toChatId().toPeerId(true)) {
            params.set('community', '1');
        }
        if (lastMsgId)
            params.set('message', '' + lastMsgId);
        if (threadId)
            params.set('thread', '' + threadId);
        const url = `#/im?${params.toString()}`;
        window.open(url, '_blank');
    }
    setListClickListener({ list, onFound, withContext = false, withArchiveContext = false, autonomous = false, openInner = false }) {
        let lastActiveListElement;
        const setPeerFunc = (openInner ? appImManager.setInnerPeer : appImManager.setPeer).bind(appImManager);
        const findAvatarWithStories = (target) => {
            return target.closest('.avatar.has-stories');
        };
        const getOpenStoryCallback = (target) => {
            const avatar = findAvatarWithStories(target);
            if (avatar)
                return () => {
                    appImManager.openStoriesFromAvatar(avatar);
                };
            const archiveAvatar = target.closest('.archive-dialog-with-stories');
            const archiveDialog = target.closest(archiveDialogTagName);
            if (archiveAvatar && archiveDialog instanceof ArchiveDialog)
                return () => {
                    var _a, _b;
                    (_b = (_a = archiveDialog.controls) === null || _a === void 0 ? void 0 : _a.openStory) === null || _b === void 0 ? void 0 : _b.call(_a);
                };
        };
        const isOpeningStoriesDisabled = () => appSidebarLeft.isCollapsed() && !appSidebarLeft.hasSomethingOpenInside();
        let willOpenStory = false;
        const setWillOpenStory = (e) => willOpenStory = !isOpeningStoriesDisabled() && !!getOpenStoryCallback(e.target);
        const isDialogListAction = (target) => {
            var _a, _b;
            return !!((_b = (_a = target).closest) === null || _b === void 0 ? void 0 : _b.call(_a, '[data-dialog-list-action]'));
        };
        list.dataset.autonomous = '' + +autonomous;
        list.addEventListener('mousedown', (e) => {
            var _a, _b, _c, _d;
            if (e.button !== 0 ||
                setWillOpenStory(e) ||
                isDialogListAction(e.target)) {
                return;
            }
            this.log('dialogs click list');
            const target = e.target;
            const archiveElem = findUpTag(target, archiveDialogTagName);
            if (archiveElem) {
                appSidebarLeft.openArchiveTab();
                return;
            }
            const elem = findDialogListElement(target);
            if (!elem || !elem.dataset?.peerId) {
                return;
            }
            const peerId = elem.dataset.peerId.toPeerId();
            const lastMsgId = +elem.dataset.mid || undefined;
            const threadId = +elem.dataset.threadId || undefined;
            const monoforumParentPeerId = +elem.dataset.monoforumParentPeerId || undefined;
            const searchQuery = lastMsgId ? elem.dataset.searchQuery : undefined;
            const openChat = () => setPeerFunc({
                peerId: monoforumParentPeerId || peerId,
                monoforumThreadId: monoforumParentPeerId ? peerId : undefined,
                lastMsgId,
                threadId: threadId,
                highlight: searchQuery ? { type: 'search', query: searchQuery } : undefined
            });
            const isSponsored = elem.dataset.sponsored === 'true';
            if (isSponsored) {
                const chip = elem.querySelector('.sponsored-peer-chip');
                // if click was inside chip, open menu
                if (chip) {
                    const rect = chip.getBoundingClientRect();
                    if (e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) {
                        if (!IS_TOUCH_SUPPORTED) {
                            simulateClickEvent(chip);
                        }
                        return;
                    }
                }
            }
            if ((onFound === null || onFound === void 0 ? void 0 : onFound(elem)) === false) {
                return;
            }
            const community = !peerId.isUser() ?
                apiManagerProxy.getChat(peerId.toChatId()) :
                undefined;
            if ((community === null || community === void 0 ? void 0 : community._) === 'community' &&
                !community.pFlags.left &&
                !threadId) {
                if (e.ctrlKey || e.metaKey) {
                    this.openDialogInNewTab(elem);
                    cancelEvent(e);
                    return;
                }
                const isFromRightSidebar = appSidebarRight.sidebarEl.contains(elem);
                this.toggleForumTabByPeerId(peerId, isFromRightSidebar ? true : undefined, false);
                return;
            }
            // Shift+click → floating chat preview (tdesktop-style). Bypasses chat selection and
            // forum-tab toggling. Ctrl/Cmd (new-tab) takes precedence and is handled below.
            // Snapshot the anchor *now* — virtual scroll reuses DOM nodes and may yank this
            // element offscreen by the time the popup constructor runs.
            if (e.shiftKey && !e.ctrlKey && !e.metaKey && !autonomous) {
                showChatPreviewPopup({
                    peerId: monoforumParentPeerId || peerId,
                    monoforumThreadId: monoforumParentPeerId ? peerId : undefined,
                    threadId,
                    lastMsgId,
                    anchor: chatPreviewAnchorFromDialogRow(elem)
                });
                cancelEvent(e);
                return;
            }
            const peer = apiManagerProxy.getPeer(peerId);
            const linkedChat = (peer === null || peer === void 0 ? void 0 : peer._) === 'channel' && ((_a = peer === null || peer === void 0 ? void 0 : peer.pFlags) === null || _a === void 0 ? void 0 : _a.monoforum) && (peer === null || peer === void 0 ? void 0 : peer.linked_monoforum_id) ?
                apiManagerProxy.getChat(peer.linked_monoforum_id) :
                undefined;
            if ((linkedChat === null || linkedChat === void 0 ? void 0 : linkedChat._) === 'channel' &&
                ((_c = (_b = linkedChat === null || linkedChat === void 0 ? void 0 : linkedChat.admin_rights) === null || _b === void 0 ? void 0 : _b.pFlags) === null || _c === void 0 ? void 0 : _c.manage_direct_messages) &&
                !elem.dataset.isAllChats &&
                !lastMsgId &&
                !e.shiftKey) {
                this.toggleForumTabByPeerId(peerId).then(() => {
                    var _a, _b;
                    if (((_b = (_a = appImManager.chat) === null || _a === void 0 ? void 0 : _a.peerId) === null || _b === void 0 ? void 0 : _b.toChatId()) !== (linkedChat === null || linkedChat === void 0 ? void 0 : linkedChat.id) && !mediaSizes.isLessThanFloatingLeftSidebar)
                        openChat();
                });
                return;
            }
            if ((peer === null || peer === void 0 ? void 0 : peer._) === 'user' && ((_d = peer === null || peer === void 0 ? void 0 : peer.pFlags) === null || _d === void 0 ? void 0 : _d.bot_forum_view) && !lastMsgId && !threadId && !elem.dataset.isAllChats && !e.shiftKey) {
                this.toggleForumTabByPeerId(peerId).then(() => {
                    var _a, _b;
                    if (((_b = (_a = appImManager.chat) === null || _a === void 0 ? void 0 : _a.peerId) === null || _b === void 0 ? void 0 : _b.toUserId()) !== peer.id && !mediaSizes.isLessThanFloatingLeftSidebar)
                        openChat();
                });
                return;
            }
            const isForum = !!elem.querySelector('.is-forum');
            if (isForum && !threadId && !e.shiftKey && !lastMsgId) {
                coordinateForumNavigation({
                    explicitTopicId: getClickedRecentForumTopicId(e.target, elem),
                    twoPane: !mediaSizes.isLessThanFloatingLeftSidebar,
                    getRecentTopics: () => this.getRecentForumTopics(peerId),
                    openTopicList: () => this.toggleForumTabByPeerId(peerId, undefined, false),
                    openConversation: (targetThreadId) => appImManager.setInnerPeer({ peerId, threadId: targetThreadId })
                });
                return;
            }
            if (e.ctrlKey || e.metaKey) {
                // TODO: How about opening a monoforum in new tab?
                this.openDialogInNewTab(elem);
                cancelEvent(e);
                return;
            }
            if (autonomous) {
                const sameElement = lastActiveListElement === elem;
                if (lastActiveListElement && !sameElement) {
                    this.setDialogActiveStatus(lastActiveListElement, false);
                }
                if (elem) {
                    this.setDialogActiveStatus(elem, true);
                    lastActiveListElement = elem;
                    this.lastActiveElements.add(elem);
                }
            }
            else if (elem) {
                // Optimistically highlight the clicked chat row on mousedown (0ms visual feedback)
                // instead of waiting for async setPeer -> peer_changed.
                for (const prevEl of this.lastActiveElements) {
                    if (prevEl !== elem) {
                        this.setDialogActiveStatus(prevEl, false);
                    }
                }
                this.lastActiveElements.clear();
                this.setDialogActiveStatus(elem, true);
                this.lastActiveElements.add(elem);
            }
            if ((!threadId && !monoforumParentPeerId || lastMsgId) &&
                this.xd.sortedList.list === list &&
                this.xd !== this.xds[FOLDER_ID_ARCHIVE]) {
                this.toggleForumTab();
            }
            openChat();
        }, { capture: true });
        // cancel link click
        // ! do not change it to attachClickEvent
        list.addEventListener('click', (e) => {
            if (isDialogListAction(e.target)) {
                return;
            }
            if (e.button === 0) {
                cancelEvent(e);
            }
            if (!willOpenStory || isOpeningStoriesDisabled())
                return;
            const callback = getOpenStoryCallback(e.target);
            callback === null || callback === void 0 ? void 0 : callback();
        }, { capture: true });
        if (withContext) {
            this.contextMenu.attach(list);
        }
        if (withArchiveContext) {
            createArchiveDialogContextMenu({
                element: list
            });
        }
    }
    createChatList(options = {}) {
        const list = document.createElement('ul');
        list.classList.add('chatlist' /* ,
          'chatlist-avatar-' + (options.avatarSize || 54) */ /* , 'chatlist-' + (options.size || 72) */);
        if (options.new) {
            list.classList.add('chatlist-new');
        }
        if (options.dialogSize) {
            list.classList.add('chatlist-' + options.dialogSize);
        }
        // if(options.ignoreClick) {
        //   list.classList.add('disable-hover');
        // }
        /* if(options.handheldsSize) {
          list.classList.add('chatlist-handhelds-' + options.handheldsSize);
        } */
        return list;
    }
    setLastMessageN(options) {
        const promise = this.setLastMessage(options);
        return promise.catch((err) => {
            if ((err === null || err === void 0 ? void 0 : err.type) !== 'MIDDLEWARE') {
                this.log.error('set last message error', err);
            }
        });
    }
    // what to show instead of the last message when there is none at all
    getEmptySubtitle(peerId, listEl) {
        if (apiManagerProxy.isBotforum(peerId)) {
            return i18n('NoMessagesYet');
        }
        if (!listEl.dataset.communityDialog) {
            return;
        }
        // a community bot has no history until its chat is started
        const peer = apiManagerProxy.getPeer(peerId);
        return (peer === null || peer === void 0 ? void 0 : peer._) === 'user' && peer.pFlags.bot ?
            getCommunityPeerSubtitle(peer) :
            undefined;
    }
    getLastMessageForDialog(dialog, lastMessage) {
        var _a, _b;
        let draftMessage;
        const { peerId, draft } = dialog;
        const peer = apiManagerProxy.getPeer(peerId);
        const isMonoforumParent = (peer === null || peer === void 0 ? void 0 : peer._) === 'channel' && ((_a = peer.pFlags) === null || _a === void 0 ? void 0 : _a.monoforum);
        if (!lastMessage) {
            if ((draft === null || draft === void 0 ? void 0 : draft._) === 'draftMessage' && !isMonoforumParent && (!peerId.isAnyChat() ||
                isForumTopic(dialog) ||
                !apiManagerProxy.isForum(peerId))) {
                draftMessage = draft;
            }
            lastMessage = dialog.topMessage;
            if ((lastMessage === null || lastMessage === void 0 ? void 0 : lastMessage.mid) !== dialog.top_message) {
                const trueLastMessage = apiManagerProxy.getMessageByPeer((dialog === null || dialog === void 0 ? void 0 : dialog.parentPeerId) || peerId, dialog.top_message);
                if (trueLastMessage && ((_b = trueLastMessage.action) === null || _b === void 0 ? void 0 : _b._) !== 'messageActionChannelJoined') {
                    lastMessage = trueLastMessage;
                }
            }
        }
        return { lastMessage, draftMessage };
    }
    /**
     * Everything the subtitle is rendered from, flattened into a comparable string.
     * `textColor` is deliberately left out: `setDialogActiveStatus` recolors the
     * already rendered custom emoji itself, so becoming (in)active must not cost
     * a re-render.
     */
    getLastMessageRenderKey(options) {
        var _a, _b;
        const { lastMessage, draftMessage } = options;
        const message = lastMessage;
        const media = lastMessage && getMediaFromMessage(lastMessage, true);
        const messageMedia = message === null || message === void 0 ? void 0 : message.media;
        return [
            options.peerId,
            options.isSaved,
            options.highlightWord,
            options.noForwardIcon,
            options.subtitlePeerId,
            options.isRestricted,
            options.isSensitive,
            options.recentTopicsKey,
            draftMessage === null || draftMessage === void 0 ? void 0 : draftMessage.date,
            draftMessage === null || draftMessage === void 0 ? void 0 : draftMessage.message,
            lastMessage === null || lastMessage === void 0 ? void 0 : lastMessage._,
            lastMessage === null || lastMessage === void 0 ? void 0 : lastMessage.peerId,
            lastMessage === null || lastMessage === void 0 ? void 0 : lastMessage.mid,
            lastMessage === null || lastMessage === void 0 ? void 0 : lastMessage.date,
            message === null || message === void 0 ? void 0 : message.edit_date,
            message === null || message === void 0 ? void 0 : message.fromId,
            message === null || message === void 0 ? void 0 : message.fwdFromId,
            (_a = message === null || message === void 0 ? void 0 : message.reply_to) === null || _a === void 0 ? void 0 : _a._,
            media === null || media === void 0 ? void 0 : media.id,
            media === null || media === void 0 ? void 0 : media.type,
            (_b = messageMedia === null || messageMedia === void 0 ? void 0 : messageMedia.pFlags) === null || _b === void 0 ? void 0 : _b.spoiler,
            messageMedia === null || messageMedia === void 0 ? void 0 : messageMedia.ttl_seconds,
            message === null || message === void 0 ? void 0 : message.message
        ].join('\x01');
    }
    async getRecentForumTopics(peerId) {
        if (mediaSizes.isLessThanFloatingLeftSidebar ||
            !apiManagerProxy.isForum(peerId) ||
            apiManagerProxy.isBotforum(peerId)) {
            return;
        }
        const dialogs = await this.managers.dialogsStorage.getFolderDialogs(peerId, true);
        const topics = dialogs.filter(isForumTopic);
        return projectRecentForumTopics(topics, (topic) => {
            var _a;
            return ((_a = apiManagerProxy.getMessageByPeer(peerId, topic.top_message)) === null || _a === void 0 ? void 0 : _a.date) || topic.date;
        });
    }
    getRecentForumTopicsForDialog(dialog) {
        const peerId = getRecentForumTopicsOwner(dialog);
        return peerId ? this.getRecentForumTopics(peerId) : undefined;
    }
    async setRecentForumTopics(dialogElement, recentTopics, middleware, isCurrent) {
        var _a;
        const { dom } = dialogElement;
        const renderKey = recentTopics === null || recentTopics === void 0 ? void 0 : recentTopics.key;
        if (dom.recentTopicsRenderKey === renderKey) {
            return;
        }
        dom.recentTopicsRenderKey = renderKey;
        (_a = dom.recentTopicsSpan) === null || _a === void 0 ? void 0 : _a.remove();
        dom.recentTopicsSpan = undefined;
        dom.listEl.classList.remove('with-midtitle');
        if (!(recentTopics === null || recentTopics === void 0 ? void 0 : recentTopics.topics.length) || !isCurrent()) {
            return;
        }
        const line = await renderRecentForumTopics({
            topics: recentTopics.topics,
            middleware,
            wrapMiddleware: dialogElement.middlewareHelper.get()
        });
        if (!line || !isCurrent()) {
            return;
        }
        const midtitle = document.createElement('div');
        midtitle.className = 'row-midtitle dialog-recent-topics';
        midtitle.replaceChildren(...line.childNodes);
        dialogElement.container.insertBefore(midtitle, dom.subtitleEl);
        dom.recentTopicsSpan = midtitle;
        dom.listEl.classList.add('with-midtitle');
    }
    async setLastMessage({ dialog, lastMessage: _lastMessage, dialogElement, highlightWord, isBatch = false, setUnread = false, noForwardIcon, setMessageId = true, subtitlePeerId }) {
        var _b, _c, _d, _e;
        if (!dialogElement) {
            dialogElement = this.xd.getDialogElement(dialog.peerId);
            if (!dialogElement) {
                return;
            }
        }
        const { dom } = dialogElement;
        const { peerId } = dialog;
        const isSaved = isSavedDialog(dialog);
        const {deferred: promise, middleware} = setPromiseMiddleware(dom, 'setLastMessagePromise');
        try {
            const {draftMessage, lastMessage} = this.getLastMessageForDialog(dialog, _lastMessage);
            const recentTopics = await middleware(this.getRecentForumTopicsForDialog(dialog));
            const isCurrent = () => dom.setLastMessagePromise === promise;
            if(!isCurrent()) {
                return;
            }
            await this.setRecentForumTopics(dialogElement, recentTopics, middleware, isCurrent);
            if(!isCurrent()) {
                return;
            }
            const isSearch = setUnread !== null && !setUnread;
            // * do not uncomment `setUnread` - unsetTyping right after this call will interrupt setting unread badges
            if( /* setUnread */!isSearch) {
                this.setUnreadMessagesN({dialog, dialogElement, isBatch, setLastMessagePromise: promise});
            }
            const isRestricted = !!lastMessage && isMessageRestricted(lastMessage);
            const isSensitive = !!lastMessage && isMessageSensitive(lastMessage);
            const renderKey = this.getLastMessageRenderKey({
                peerId,
                isSaved,
                lastMessage,
                draftMessage,
                highlightWord,
                noForwardIcon,
                subtitlePeerId,
                isRestricted,
                isSensitive,
                recentTopicsKey: recentTopics === null || recentTopics === void 0 ? void 0 : recentTopics.key
            });
            // * the key is dropped for the whole render and only restored once the new
            // * subtitle is in the DOM, so a render interrupted by the middleware can
            // * never leave a stale key behind
            const previousRenderParts = dom.lastMessageRenderParts;
            const canSkipRender = dom.lastMessageRenderKey === renderKey &&
                isRenderedSubtitleIntact(dom);
            delete dom.lastMessageRenderKey;
            delete dom.lastMessageRenderParts;
            if(!lastMessage && !draftMessage && !subtitlePeerId /*  || (lastMessage._ === 'messageService' && !lastMessage.rReply) */) {
                // * not guarded by the key: the placeholder also depends on the peer being a
                // * botforum / community dialog, and rendering it costs a single element
                const emptySubtitle = this.getEmptySubtitle(peerId, dom.listEl);
                disposeTextHighlight(dom);
                dom.lastMessageSpan.replaceChildren(...(emptySubtitle ? [emptySubtitle] : []));
                dom.lastTimeSpan.replaceChildren();
                delete dom.listEl.dataset.mid;
                delete dom.listEl.dataset.searchQuery;
                promise.resolve();
                return;
            }
            // set it before content so won't have bug in appSearch
            if(isSearch && setMessageId && lastMessage) {
                dom.listEl.dataset.mid = '' + lastMessage.mid;
                const replyTo = lastMessage.reply_to;
                if((_b = replyTo === null || replyTo === void 0 ? void 0 : replyTo.pFlags) === null || _b === void 0 ? void 0 : _b.forum_topic) {
                    dom.listEl.dataset.threadId = '' + getMessageThreadId(lastMessage);
                }
            }
            // * the click on the row carries the query on to the chat, so the found text
            // * lights up in the bubble too
            if(highlightWord)
                dom.listEl.dataset.searchQuery = highlightWord;
            else
                delete dom.listEl.dataset.searchQuery;
            let renderedParts = canSkipRender ? previousRenderParts : undefined;
            /* if(!dom.lastMessageSpan.classList.contains('user-typing')) */ if(!canSkipRender) {
                let mediaContainer;
                const mediaParts = [];
                if(lastMessage && !draftMessage && !isRestricted) {
                    const media = getMediaFromMessage(lastMessage, true);
                    const videoTypes = new Set(['video', 'gif', 'round']);
                    if(media && (media._ === 'photo' || videoTypes.has(media.type)) && !((_c = ((lastMessage.media))) === null || _c === void 0 ? void 0 : _c.ttl_seconds)) {
                        const spoiler = (_e = (_d = lastMessage.media) === null || _d === void 0 ? void 0 : _d.pFlags) === null || _e === void 0 ? void 0 : _e.spoiler;
                        const size = choosePhotoSize(media, 20, 20);
                        if(size._ !== 'photoSizeEmpty') {
                            mediaContainer = document.createElement('div');
                            mediaContainer.classList.add('dialog-subtitle-media');
                            if(media.type === 'round') {
                                mediaContainer.classList.add('is-round');
                            }
                            mediaParts.push(wrapPhoto({
                                photo: media,
                                message: lastMessage,
                                container: mediaContainer,
                                withoutPreloader: true,
                                size
                            }).then(() => {
                                if(spoiler || isSensitive) {
                                    return wrapMediaSpoiler({
                                        media: media,
                                        width: 20,
                                        height: 20,
                                        multiply: 0.1,
                                        middleware: this.stateMiddlewareHelper.get(),
                                        animationGroup: 'none'
                                    }).then((el) => {
                                        mediaContainer.append(el);
                                        return mediaContainer;
                                    });
                                }
                                return mediaContainer;
                            }));
                            if(videoTypes.has(media.type)) {
                                const playIcon = Icon('play', 'dialog-subtitle-media-play');
                                mediaContainer.append(playIcon);
                            }
                        }
                    }
                }
                const withoutMediaType = !!mediaContainer && !!(lastMessage === null || lastMessage === void 0 ? void 0 : lastMessage.message);
                const parts = await renderDialogSubtitleParts({
                    peerId,
                    isSaved,
                    lastMessage,
                    draftMessage,
                    noForwardIcon,
                    mediaParts,
                    withoutMediaType,
                    prependPeerId: subtitlePeerId,
                    middleware,
                    messageRenderer: wrapMessageForReply,
                    peerTitleRenderer: wrapPeerTitle,
                    textColor: this.getTextColor(dom.listEl.classList.contains('active'))
                });
                dom.lastMessageSpan.classList.add('dialog-subtitle-flex');
                disposeTextHighlight(dom);
                dom.lastMessageSpan.replaceChildren(...parts);
                renderedParts = parts;
                // * the last part is the message text itself (the ones before are the sender, the
                // * draft label, media thumbs) — that is where the query was matched
                if(highlightWord && lastMessage) {
                    dom.textHighlight = highlightText({
                        container: parts[parts.length - 1],
                        match: {type: 'search', query: highlightWord}
                    });
                }
            }
            // * the label is relative to the current day, so it is refreshed even when
            // * the subtitle itself was left alone
            if(lastMessage || draftMessage /*  && lastMessage._ !== 'draftMessage' */) {
                const date = draftMessage ? Math.max(draftMessage.date, (lastMessage === null || lastMessage === void 0 ? void 0 : lastMessage.date) || 0) : lastMessage.date;
                replaceContent(dom.lastTimeSpan, formatDateAccordingToTodayNew(new Date(date * 1000)));
            }
            else
                dom.lastTimeSpan.textContent = '';
            dom.lastMessageRenderKey = renderKey;
            dom.lastMessageRenderParts = renderedParts;
            promise.resolve();
        }
        catch(err) {
            promise.reject(err);
            throw err;
        }
        finally {
            if(!promise.isFulfilled && !promise.isRejected) {
                promise.resolve();
            }
        }
    }
    setUnreadMessagesN(options) {
        return this.setUnreadMessages(options).catch((err) => {
            if(err?.type !== 'MIDDLEWARE') {
                this.log?.error('set unread messages error', err);
            }
        });
    }
    async setUnreadMessages({dialog, dialogElement, isBatch = false, setLastMessagePromise, forumUnreadCount: resolvedForumUnreadCount}) {
        var _b, _c, _d;
        const {dom} = dialogElement;
        if(!dom) {
            // this.log.error('setUnreadMessages no dom!', dialog);
            return;
        }
        const isTopic = isForumTopic(dialog);
        const isSaved = isSavedDialog(dialog);
        const isMonoforumThread = isMonoforumDialog(dialog);
        const isAllChats = !!((_d = (_c = (_b = dialogElement === null || dialogElement === void 0 ? void 0 : dialogElement.dom) === null || _b === void 0 ? void 0 : _b.listEl) === null || _c === void 0 ? void 0 : _c.dataset) === null || _d === void 0 ? void 0 : _d.isAllChats);
        const {deferred, middleware} = setPromiseMiddleware(dom, 'setUnreadMessagePromise');
        try {
            const {peerId} = dialog;
            const shouldCheckForumUnread = peerId.isAnyChat() && !isTopic && apiManagerProxy.isForum(peerId) && !dialog.pFlags?.view_forum_as_messages;
            const notifySettings = dialog.notify_settings;
            let localMuted;
            if(peerId === rootScope.myId) {
                localMuted = false;
            }
            else if(!isTopic && notifySettings) {
                if(notifySettings.mute_until !== undefined || notifySettings.silent !== undefined) {
                    localMuted = isNotifyMuted(notifySettings);
                }
                else if(this.notifyPeerTypeSettings && !apiManagerProxy.getPeer(peerId)?.linked_community_id) {
                    const peerTypeKey = peerId.isUser() ? 'notifyUsers' : (apiManagerProxy.isBroadcast(peerId) ? 'notifyBroadcasts' : 'notifyChats');
                    const peerTypeSettings = normalizeNotifyPeerTypeSettings(this.notifyPeerTypeSettings);
                    const typeSettings = peerTypeSettings?.[peerTypeKey];
                    if(typeSettings) {
                        localMuted = isNotifyMuted(typeSettings);
                    }
                }
            }
            const activeFilterId = dialogElement.filterId !== undefined ?
                dialogElement.filterId :
                (dialogElement.isMainList ? FOLDER_ID_ALL : this.filterId);
            const renderedPinnedPeerIds = this.filtersRendered?.[activeFilterId]?.filter?.pinnedPeerIds;
            const listPinnedPeerIds = this.xds?.[activeFilterId]?.filterPinnedPeerIds;
            const localPinned = isTopic || isSaved || REAL_FOLDERS.has(activeFilterId) ?
                !!dialog.pFlags?.pinned :
                (renderedPinnedPeerIds ?
                    renderedPinnedPeerIds.includes(peerId) :
                    (listPinnedPeerIds instanceof Set && listPinnedPeerIds.size ?
                        listPinnedPeerIds.has(peerId) :
                        undefined));
            const localUnread = !isSaved && Boolean(dialog.unread_count || dialog.pFlags?.unread_mark);
            const promises = Promise.all([
                localMuted !== undefined ?
                    localMuted :
                    this.managers.appNotificationsManager.isPeerLocalMuted({peerId: peerId, respectType: true, threadId: isTopic ? dialog.id : undefined}),
                !isSaved ? this.getLastMessageForDialog(dialog) : undefined,
                localPinned !== undefined ? localPinned : this.managers.dialogsStorage.isDialogPinned(peerId, activeFilterId),
                localUnread,
                shouldCheckForumUnread ? (() => {
                    if(resolvedForumUnreadCount !== undefined) {
                        return resolvedForumUnreadCount;
                    }
                    const topics = getForumTopics(peerId);
                    const localCount = topics.length ? readForumUnreadCount(topics) : {count: 0, hasUnmuted: false};
                    void this.managers.dialogsStorage.getForumUnreadCount(peerId, true).then((fresh) => {
                        if(!fresh || (fresh.count === localCount.count && fresh.hasUnmuted === localCount.hasUnmuted)) {
                            return;
                        }
                        this.setUnreadMessagesN({dialog, dialogElement, forumUnreadCount: fresh});
                    }).catch(noop);
                    return localCount;
                })() : undefined
            ]);
            let [isPeerMuted, m, isPinned, isDialogUnread, forumUnreadCount] = await middleware(promises);
            const {count: unreadTopicsCount, hasUnmuted: hasUnmutedTopic} = forumUnreadCount || {};
            const {draftMessage, lastMessage} = m || {};
            let setStatusMessage;
            if(!draftMessage && lastMessage && lastMessage.pFlags.out && lastMessage.peerId !== rootScope.myId) {
                setStatusMessage = lastMessage;
            }
            const unreadCount = unreadTopicsCount !== null && unreadTopicsCount !== void 0 ? unreadTopicsCount : (isSaved ? 0 : dialog.unread_count);
            if(unreadTopicsCount !== undefined) {
                isDialogUnread = !!unreadCount;
            }
            if(isTopic && !isDialogUnread) {
                isDialogUnread = !getServerMessageId(dialog.read_inbox_max_id);
            }
            if(isAllChats) {
                isDialogUnread = false;
            }
            // dom.messageEl.classList.toggle('has-badge', hasBadge);
            // * have to await all promises before modifying something
            if(setLastMessagePromise) {
                try {
                    await middleware(setLastMessagePromise);
                }
                catch(err) {
                    if(dom.setUnreadMessagePromise !== deferred) {
                        return;
                    }
                }
            }
            const transitionDuration = isBatch ? 0 : BADGE_TRANSITION_TIME;
            dom.listEl.classList.toggle('no-unmuted-topic', !isPeerMuted && hasUnmutedTopic !== undefined && !hasUnmutedTopic);
            setSendingStatus(dom.statusSpan, isTopic && dialog.pFlags.closed ? 'premium_lock' : setStatusMessage, true);
            // if(isTopic) {
            //   dom.statusSpan.parentElement.classList.toggle('is-closed', !!dialog.pFlags.closed);
            // }
            const hasPinnedBadge = isPinned && !isMonoforumThread && !isAllChats;
            const hasUnreadBadge = isDialogUnread;
            const hasUnreadAvatarBadge = dialogElement.isMainList !== false &&
                this.xd !== this.xds[FOLDER_ID_ARCHIVE] &&
                !isTopic &&
                !isMonoforumThread &&
                !isAllChats &&
                (!!this.forumTab || appSidebarLeft.isCollapsed()) &&
                isDialogUnread;
            // * `unreadCount` counts the unread topics for a forum, so the mention state
            // * must be derived from it too — not from `dialog.unread_count`
            const {isMention, hasMentionsBadge} = getDialogMentionBadgeState({
                unreadCount,
                unreadMessagesCount: dialog.unread_count,
                unreadMentionsCount: isSaved || isMonoforumThread ? 0 : dialog.unread_mentions_count,
                hasUnreadBadge
            });
            const hasReactionsBadge = isSaved ? false : !!dialog.unread_reactions_count;
            const hasPollVotesBadge = isSaved || isMonoforumThread ? false : !!dialog.unread_poll_votes_count;
            // * a bot's main mini app opens right from its row in the chat list, as in the official apps -
            // * where the row has nothing unread to show in its place
            dialogElement.hasBotMainApp = peerId.isUser() && !!apiManagerProxy.getUser(peerId.toUserId())?.pFlags?.bot_has_main_app;
            const hasBotAppButton = !!dialogElement.isMainList &&
                dialogElement.hasBotMainApp &&
                !hasUnreadBadge &&
                !hasMentionsBadge &&
                !hasReactionsBadge &&
                !hasPollVotesBadge;
            let unreadBadgeText;
            if(hasUnreadBadge) {
                // dom.unreadMessagesSpan.innerText = '' + (unreadCount ? formatNumber(unreadCount, 1) : ' ');
                unreadBadgeText = isMention ? '@' : '' + (unreadCount ? formatNumber(unreadCount, 1) : ' ');
            }
            dialogElement.setBadgeState({
                muted: isPeerMuted,
                pinned: hasPinnedBadge,
                unread: hasUnreadBadge,
                unreadText: unreadBadgeText,
                unreadMention: isMention,
                unreadAvatar: hasUnreadAvatarBadge,
                unreadAvatarText: unreadBadgeText || undefined,
                mentions: hasMentionsBadge,
                reactions: hasReactionsBadge,
                pollVotes: hasPollVotesBadge,
                botApp: hasBotAppButton,
                transitionDuration
            });
            if(isTopic && dom.unreadBadge) {
                const notVisited = isDialogUnread && unreadBadgeText === ' ';
                dom.unreadBadge.classList.toggle('not-visited', notVisited);
            }
            // if(isPinned && !isUnread && !isMention) {
            //   dom.unreadBadge.classList.add('badge-icon', 'dialog-pinned-icon');
            //   dom.unreadBadge.replaceChildren(Icon('chatspinned'));
            // } else if(dom.unreadBadge) {
            //   dom.unreadBadge.classList.remove('badge-icon', 'dialog-pinned-icon');
            //   if(!unreadBadgeText) {
            //     dom.unreadBadge.replaceChildren();
            //   }
            // }
            deferred.resolve();
        }
        catch(err) {
            deferred.reject(err);
            throw err;
        }
        finally {
            if(!deferred.isFulfilled && !deferred.isRejected) {
                deferred.resolve();
            }
        }
    }
    async getDialog(dialog, { threadOrSavedId, monoforumParentPeerId } = {}) {
        if (typeof (dialog) !== 'object') {
            let originalDialog;
            if (monoforumParentPeerId) {
                originalDialog = await this.managers.monoforumDialogsStorage.getDialogByParent(monoforumParentPeerId, dialog);
                if (!originalDialog)
                    return {
                        peerId: dialog || NULL_PEER_ID,
                        pFlags: {}
                    };
            }
            else if (threadOrSavedId) {
                if (dialog === rootScope.myId) {
                    originalDialog = await this.managers.dialogsStorage.getAnyDialog(dialog, threadOrSavedId);
                    if (!originalDialog) {
                        const peerId = dialog || NULL_PEER_ID;
                        return {
                            peerId,
                            pFlags: {}
                        };
                    }
                }
                else {
                    originalDialog = await this.managers.dialogsStorage.getForumTopic(dialog, threadOrSavedId);
                    if (!originalDialog) {
                        const peerId = dialog || NULL_PEER_ID;
                        return {
                            peerId,
                            pFlags: {}
                        };
                    }
                }
            }
            else {
                originalDialog = getDialog(dialog) || await this.managers.appMessagesManager.getDialogOnly(dialog);
                if (!originalDialog) {
                    const peerId = dialog || NULL_PEER_ID;
                    return {
                        peerId,
                        peer: await this.managers.appPeersManager.getOutputPeer(peerId),
                        pFlags: {}
                    };
                }
            }
            return originalDialog;
        }
        return dialog;
    }
    addListDialog(options) {
        options.autonomous = false;
        options.withStories = true;
        const ret = this.addDialogNew(options);
        if(ret) {
            const promise = this.initDialog(ret, options);
            if(options.isBatch) {
                void promise.catch(noop);
            } else {
                options.loadPromises?.push(promise);
            }
            options.onInitPromise?.(promise);
        }
        if (ret && this.lazyLoadQueue) {
            const div = ret.dom.listEl;
            const lazyLoadElement = {
                div,
                load: async() => {
                    await pause(200);
                    if(!this.lazyLoadQueue.intersector.isVisible(div)) {
                        this.lazyLoadQueue.push(lazyLoadElement); // * to process again
                        return;
                    }
                    if(appImManager.chat?.setPeerPromise) {
                        this.lazyLoadQueue.push(lazyLoadElement);
                        return;
                    }
                    const getHistoryOptions = {
                        peerId: options.monoforumParentPeerId || options.peerId,
                        threadId: options.threadId,
                        monoforumThreadId: options.monoforumParentPeerId ? options.peerId : undefined,
                        limit: 50
                    };
                    const readMaxId = await this.managers.appMessagesManager.getReadMaxIdIfUnread(options.peerId, options.threadId);
                    if (readMaxId) {
                        const limit = Math.floor(getHistoryOptions.limit / 2);
                        await this.managers.appMessagesManager.getHistory(Object.assign(Object.assign({}, getHistoryOptions), { offsetId: readMaxId || undefined, backLimit: readMaxId ? limit : undefined, limit }));
                    }
                    return this.managers.appMessagesManager.getHistory(getHistoryOptions);
                }
            };
            this.lazyLoadQueue.push(lazyLoadElement);
            ret.middlewareHelper.onDestroy(() => {
                this.lazyLoadQueue.delete(lazyLoadElement);
            });
        }
        return ret;
    }
    initDialog(dialogElement, options) {
        const { peerId } = options;
        const getDialogPromise = this.getDialog(options.dialog || peerId, {
            threadOrSavedId: options.threadId,
            monoforumParentPeerId: options.monoforumParentPeerId
        });
        const promise = getDialogPromise.then((dialog) => {
            const promises = [];
            const isUser = peerId.isUser();
            if (!isUser && isDialog(dialog)) {
                promises.push(this.xd.processDialogForCallStatus(peerId, dialogElement.dom));
            }
            if (peerId !== rootScope.myId && isUser) {
                promises.push(this.managers.appUsersManager.getUserStatus(peerId.toUserId()).then((status) => {
                    if ((status === null || status === void 0 ? void 0 : status._) === 'userStatusOnline') {
                        this.xd.setOnlineStatus(dialogElement.dom.avatarEl.node, true);
                    }
                }));
            }
            promises.push(this.setLastMessageN({
                dialog,
                dialogElement: dialogElement,
                isBatch: options.isBatch,
                lastMessage: options.lastMessage,
                setUnread: true
            }));
            const allPromise = Promise.all(promises);
            // * a row built while the peer is already typing gets no `peer_typings` event
            // * of its own, so the indicator has to be restored here — after the subtitle
            // * is rendered, and off the returned promise so it never delays the row
            allPromise.then(() => setDialogTyping({
                dom: dialogElement.dom,
                peerId,
                threadId: isForumTopic(dialog) ? dialog.id : undefined
            })).catch(noop);
            return allPromise;
        });
        return promise;
    }
    /**
     * use for rendering search result
     */
    addDialogAndSetLastMessage(options) {
        const { peerId, message, query } = options;
        const ret = this.addDialogNew(Object.assign(Object.assign(Object.assign({}, options), getMessageSenderPeerIdOrName(message)), { peerId }));
        this.setLastMessageN({
            dialog: { _: 'dialog', peerId },
            lastMessage: message,
            dialogElement: ret,
            highlightWord: query
        });
        if (message.peerId !== peerId) {
            ret.dom.listEl.dataset.peerId = '' + message.peerId;
        }
        return ret;
    }
    addDialogNew(options) {
        const d = new DialogElement(Object.assign({ autonomous: !!options.container, avatarSize: 'bigger' }, options
        // avatarSize: !options.avatarSize || options.avatarSize >= 54 ? 'bigger' : 'abitbigger',
        ));
        d.container.dialogElement = d;
        if (options.container) {
            const method = options.append === false ? 'prepend' : 'append';
            options.container[method](d.container);
        }
        return d;
        // return this.addDialog(options.peerId, options.container, options.rippleEnabled, options.onlyFirstName, options.meAsSaved, options.append, options.avatarSize, options.autonomous, options.lazyLoadQueue, options.loadPromises, options.fromName, options.noIcons);
    }
    showPollCancelConfirmation(randomId) {
        const listenerSetter = new ListenerSetter;
        let popup;
        const onSent = () => {
            toastNew({
                langPackKey: 'CancelPollConfirm.Timeout'
            });
        };
        listenerSetter.add(rootScope)('message_sent', ({ tempMessage }) => {
            if ((tempMessage === null || tempMessage === void 0 ? void 0 : tempMessage.random_id) === randomId) {
                popup === null || popup === void 0 ? void 0 : popup.hide();
                onSent();
            }
        });
        confirmationPopup({
            titleLangKey: 'CancelPollConfirm.Title',
            descriptionLangKey: 'CancelPollConfirm.Description',
            button: {
                langKey: 'CancelPollConfirm.Button'
            },
            onPopup: (p) => {
                popup = p;
            }
        }).then(() => {
            this.managers.appMessagesManager.cancelPendingMessage(randomId).then((wasCanceled) => {
                if (!wasCanceled) {
                    onSent();
                }
            });
        }, noop).finally(() => {
            listenerSetter.removeAll();
        });
    }
}
const appDialogsManager = new AppDialogsManager();
MOUNT_CLASS_TO.appDialogsManager = appDialogsManager;
export default appDialogsManager;
