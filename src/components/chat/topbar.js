var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { RIGHT_COLUMN_ACTIVE_CLASSNAME } from '@components/sidebarRight';
import mediaSizes, { ScreenSize } from '@helpers/mediaSizes';
import rootScope from '@lib/rootScope';
import ButtonIcon from '@components/buttonIcon';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import createChatPinnedMessage from '@components/chat/pinnedMessage';
import ListenerSetter from '@helpers/listenerSetter';
import PopupDeleteDialog from '@components/popups/deleteDialog';
import { showPeerReport } from '@components/popups/reportAd';
import { LEFT_COLUMN_ACTIVE_CLASSNAME } from '@components/sidebarLeft';
import PeerTitle from '@components/peerTitle';
import I18n, { i18n } from '@lib/langPack';
import findUpClassName from '@helpers/dom/findUpClassName';
import blurActiveElement from '@helpers/dom/blurActiveElement';
import cancelEvent from '@helpers/dom/cancelEvent';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import { toastNew } from '@components/toast';
import replaceContent from '@helpers/dom/replaceContent';
import { showSharingPickerPopup } from '@components/popups/pickUser';
import PopupPeer from '@components/popups/peer';
import { AppEditContactTab } from '@components/solidJsTabs/tabs';
import IS_GROUP_CALL_SUPPORTED from '@environment/groupCallSupport';
import IS_CALL_SUPPORTED from '@environment/callSupport';
import PopupMute from '@components/popups/mute';
import hasRights from '@appManagers/utils/chats/hasRights';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import groupCallsController from '@lib/calls/groupCallsController';
import apiManagerProxy from '@lib/apiManagerProxy';
import { makeMediaSize } from '@helpers/mediaSize';
import { FOLDER_ID_ALL } from '@appManagers/constants';
import formatNumber from '@helpers/number/formatNumber';
import PopupElement from '@components/popups';
import { modifyAckedPromise } from '@helpers/modifyAckedResult';
import callbackify from '@helpers/callbackify';
import confirmationPopup from '@components/confirmationPopup';
import IS_LIVE_STREAM_SUPPORTED from '@environment/liveStreamSupport';
import { avatarNew, findUpAvatar } from '@components/avatarNew';
import { getMiddleware } from '@helpers/middleware';
import setBadgeContent from '@helpers/setBadgeContent';
import createBadge from '@helpers/createBadge';
import AppStatisticsTab from '@components/sidebarRight/tabs/statistics';
import { ChatType } from './chatType';
import { RtmpStartStreamPopup } from '@components/rtmp/adminPopup';
import assumeType from '@helpers/assumeType';
import PopupSendGift from '@components/popups/sendGift';
import PaidMessagesInterceptor, { PAYMENT_REJECTED } from '@components/chat/paidMessagesInterceptor';
import { openRemoveFeePopup } from '@components/chat/removeFee';
import { createTopbarPlates } from '@components/chat/topbarPlates';
import pause from '@helpers/schedulers/pause';
import appImManager from '@lib/appImManager';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import namedPromises from '@helpers/namedPromises';
import appDialogsManager from '@lib/appDialogsManager';
import { createEffect, createRoot, on, untrack } from 'solid-js';
import SolidJSHotReloadGuardProvider from '@lib/solidjs/hotReloadGuardProvider';
import { AppAdminRecentActionsTab } from '@components/solidJsTabs/tabs';
import { setAppSettings } from '@stores/appSettings';
import { wrapAsyncClickHandler } from '@helpers/wrapAsyncClickHandler';
import liteMode from '@helpers/liteMode';
import createSubmenuTrigger from '@components/createSubmenuTrigger';
import ButtonMenu from '@components/buttonMenu';
import Icon from '@components/icon';
import { getDefaultOptions } from '@components/sidebarLeft/tabs/autoDeleteMessages/options';
import { createAutoDeleteIcon } from '@components/autoDeleteIcon';
import PopupPremium from '@components/popups/premium';
import showNoForwardsPopup from '@components/popups/noForwards';
import showAddBotToChat from '@components/popups/addBotToChat';
import openBoosts from '@components/openBoosts';
import getAddBotToChatAction from '@appManagers/utils/bots/getAddBotToChatAction';
import canReportBot from '@appManagers/utils/bots/canReportBot';
import { handleChannelsTooMuch } from '@components/popups/channelsTooMuch';
import handleCommunityChatJoinError from '@components/communities/handleCommunityChatJoinError';
export default class ChatTopbar {
    constructor(chat, appSidebarRight, managers) {
        this.chat = chat;
        this.appSidebarRight = appSidebarRight;
        this.managers = managers;
        this.verifyButtons = (e) => {
            const isMenuOpen = !!e || !!(this.btnMore && this.btnMore.classList.contains('menu-open'));
            e && cancelEvent(e);
            const r = () => __awaiter(this, void 0, void 0, function* () {
                const buttons = this.buttonsToVerify.concat(isMenuOpen ? this.menuButtons : []);
                const results = yield Promise.all(buttons.map((button) => __awaiter(this, void 0, void 0, function* () {
                    return {
                        result: yield button.verify(),
                        button
                    };
                })));
                results.forEach(({ button, result }) => {
                    var _a;
                    (_a = button.element) === null || _a === void 0 ? void 0 : _a.classList.toggle('hide', !result);
                });
            });
            r();
        };
        this.verifyRtmpButton = () => __awaiter(this, void 0, void 0, function* () {
            var _a;
            if (!this.chat.isBroadcast || this.chat.type !== ChatType.Chat) {
                return false;
            }
            const currentGroupCall = groupCallsController.groupCall;
            const chatId = this.peerId.toChatId();
            if ((currentGroupCall === null || currentGroupCall === void 0 ? void 0 : currentGroupCall.chatId) === chatId) {
                return false;
            }
            const chat = this.chat.peer;
            if (!chat) {
                return false;
            }
            const isCallActive = !!((_a = chat.pFlags) === null || _a === void 0 ? void 0 : _a.call_active);
            if (isCallActive) {
                return false;
            }
            return hasRights(chat, 'manage_call');
        });
        this.verifyVideoChatButton = (type) => __awaiter(this, void 0, void 0, function* () {
            var _a;
            if (!IS_GROUP_CALL_SUPPORTED ||
                this.peerId.isUser() ||
                this.chat.type !== ChatType.Chat ||
                this.chat.threadId)
                return false;
            const currentGroupCall = groupCallsController.groupCall;
            const chatId = this.peerId.toChatId();
            if ((currentGroupCall === null || currentGroupCall === void 0 ? void 0 : currentGroupCall.chatId) === chatId) {
                return false;
            }
            if (type) {
                if (((type === 'group' && !this.chat.isAnyGroup)) ||
                    ((type === 'broadcast' && !this.chat.isBroadcast))) {
                    return false;
                }
            }
            const chat = this.chat.peer;
            const isCallActive = !!((_a = chat.pFlags) === null || _a === void 0 ? void 0 : _a.call_active);
            const canManageCall = hasRights(chat, 'manage_call');
            if (type === 'nonadmin' && canManageCall && this.chat.isBroadcast) {
                return false; // * hide live stream top button
            }
            const needActiveCall = !canManageCall;
            if (!isCallActive) {
                return !needActiveCall;
            }
            const fullChat = yield this.managers.appProfileManager.getChatFull(chatId);
            if (!('call' in fullChat) || !fullChat.call) {
                return false;
            }
            const inputGroupCall = fullChat.call;
            const groupCall = yield this.managers.appGroupCallsManager.getGroupCallFull(inputGroupCall.id);
            if ((groupCall === null || groupCall === void 0 ? void 0 : groupCall._) !== 'groupCall')
                return false;
            return !groupCall.pFlags.rtmp_stream;
        });
        this.verifyCallButton = (type) => __awaiter(this, void 0, void 0, function* () {
            if (!IS_CALL_SUPPORTED || !this.peerId.isUser() || this.chat.type !== ChatType.Chat)
                return false;
            const userId = this.peerId.toUserId();
            const userFull = yield this.managers.appProfileManager.getCachedFullUser(userId);
            return !!userFull && !!(type === 'voice' ? userFull.pFlags.phone_calls_available : userFull.pFlags.video_calls_available);
        });
        this.verifyIfCanReportChat = () => {
            if (this.chat.type !== ChatType.Chat ||
                this.chat.threadId ||
                this.chat.isMonoforum) {
                return false;
            }
            const peer = this.chat.peer;
            if ((peer === null || peer === void 0 ? void 0 : peer._) === 'user') {
                return canReportBot(this.peerId, peer);
            }
            return !!peer && (peer._ === 'chat' || peer._ === 'channel') && !peer.pFlags.creator;
        };
        this.verifyIfCanDeleteChat = () => __awaiter(this, void 0, void 0, function* () {
            var _a, _b;
            if (this.chat.isMonoforum) {
                const chat = this.chat.peer;
                return (chat === null || chat === void 0 ? void 0 : chat._) === 'channel' && !((_a = chat === null || chat === void 0 ? void 0 : chat.pFlags) === null || _a === void 0 ? void 0 : _a.creator) && !((_b = chat === null || chat === void 0 ? void 0 : chat.pFlags) === null || _b === void 0 ? void 0 : _b.left);
            }
            if (this.chat.type === ChatType.Saved)
                return true;
            return (this.chat.type === ChatType.Chat &&
                !!(yield this.managers.appMessagesManager.getDialogOnly(this.peerId)));
        });
        this.verifyToggleFee = (requirePayment) => __awaiter(this, void 0, void 0, function* () {
            var _a, _b;
            if (!this.chat.monoforumThreadId)
                return;
            const { chat, dialog } = yield namedPromises({
                chat: this.chat.peer,
                dialog: this.managers.monoforumDialogsStorage.getDialogByParent(this.peerId, this.chat.monoforumThreadId)
            });
            if ((chat === null || chat === void 0 ? void 0 : chat._) !== 'channel' || !(chat === null || chat === void 0 ? void 0 : chat.send_paid_messages_stars))
                return false;
            return requirePayment ? !!((_a = dialog === null || dialog === void 0 ? void 0 : dialog.pFlags) === null || _a === void 0 ? void 0 : _a.nopaid_messages_exception) : !((_b = dialog === null || dialog === void 0 ? void 0 : dialog.pFlags) === null || _b === void 0 ? void 0 : _b.nopaid_messages_exception);
        });
        this.onToggleFeeClick = (requirePayment) => __awaiter(this, void 0, void 0, function* () {
            const peerId = this.chat.monoforumThreadId;
            const parentPeerId = this.chat.peerId;
            if (!peerId || !parentPeerId)
                return;
            try {
                yield openRemoveFeePopup({ peerId, parentPeerId, requirePayment, managers: this.managers });
            }
            catch (_a) { }
        });
        this.onJoinGroupCallClick = () => {
            this.chat.appImManager.joinGroupCall(this.peerId);
        };
        this.onFilterActionsClick = wrapAsyncClickHandler(() => __awaiter(this, void 0, void 0, function* () {
            const { default: LogFiltersPopup } = yield import('./logFiltersPopup');
            new LogFiltersPopup({
                channelId: this.peerId.toChatId(),
                isBroadcast: this.chat.isBroadcast,
                committedFilters: this.chat.bubbles.committedLogsFilters,
                HotReloadGuard: SolidJSHotReloadGuardProvider,
                onFinish: ({ committedFilters }) => {
                    this.chat.bubbles.setLogFilters(committedFilters);
                }
            }).show();
        }));
        this.onJoinClick = (button) => __awaiter(this, void 0, void 0, function* () {
            const middleware = this.chat.bubbles.getMiddleware();
            button.setAttribute('disabled', 'true');
            const chatId = this.peerId.toChatId();
            const isChannel = yield this.managers.appChatsManager.isChannel(chatId);
            const promise = handleChannelsTooMuch(() => {
                return isChannel ?
                    this.managers.appChatsManager.joinChannel(chatId) :
                    this.managers.appChatsManager.addChatUser(chatId, rootScope.myId);
            });
            promise.then((result) => {
                if ((result === null || result === void 0 ? void 0 : result._) === 'chatInviteJoinWebView') {
                    void this.chat.appImManager.openJoinChatWebView(result);
                }
            }).catch((err) => {
                assumeType(err);
                const chat = this.chat.peer;
                const isBroadcast = (chat === null || chat === void 0 ? void 0 : chat._) === 'channel' &&
                    !!chat.pFlags.broadcast;
                if (handleCommunityChatJoinError({
                    error: err,
                    isBroadcast,
                    communityId: (chat === null || chat === void 0 ? void 0 : chat._) === 'channel' && chat.linked_community_id ?
                        chat.linked_community_id.toChatId() :
                        undefined,
                    managers: this.managers
                })) {
                    return;
                }
                throw err;
            }).finally(() => {
                if (!middleware()) {
                    return;
                }
                button.removeAttribute('disabled');
            });
        });
        this.canClickOnDirectMessagesBtn = true;
        this.onDirectMessagesClick = () => __awaiter(this, void 0, void 0, function* () {
            if (!this.canClickOnDirectMessagesBtn || !this.peerId.isAnyChat())
                return;
            this.canClickOnDirectMessagesBtn = false;
            pause(200).then(() => this.canClickOnDirectMessagesBtn = true);
            const chat = this.chat.peer;
            if (chat._ !== 'channel')
                return;
            appImManager.setInnerPeer({
                peerId: chat.linked_monoforum_id.toPeerId(true)
            });
        });
        this.onMuteClick = () => {
            PopupElement.createPopup(PopupMute, this.peerId);
        };
        this.onUnmuteClick = () => {
            this.managers.appMessagesManager.togglePeerMute({ peerId: this.peerId, threadId: this.chat.threadId });
        };
        this.onResize = () => {
            this.setFloating();
        };
        this.onChangeScreen = (from, to) => {
            this.onResize();
        };
        /**
         * Plate swap deferred from `setupPinnedMessageForPeer` until the
         * bubbles-mount moment inside `bubbles.setPeer`. `kind='install'`
         * carries a detached new plate and (optionally) a `prepareInitialPromise`
         * that resolves once the new plate's content is rendered — awaited
         * by `revealPreparedPinnedMessage` with a timeout so plate and bubbles
         * paint together. `kind='destroy'` means the new peer has no plate,
         * but the old one must stay visible until bubbles swap.
         */
        this.pendingPinnedSetup = null;
        this.setFloating = () => {
            var _a;
            // Preview omits `floatingPlatesWrapper` from the live DOM (see `construct`). The plate
            // controllers still exist for the rest of the code, and a peer with a pinned message
            // would mark the pinnedMessage plate visible — its hardcoded `height: 48` + TOPBAR_GAP
            // would leak into `--pinned-floating-height` / `pinnedFloatingHeightPx` and inflate
            // `bubbles-padding-top` from 56 to 112 above the first message. Bail early.
            if (this.chat.isPreview)
                return;
            const containers = [
                this.pinnedMessage,
                ...(((_a = this.plates) === null || _a === void 0 ? void 0 : _a.all) || [])
            ].filter(Boolean);
            const TOPBAR_GAP = 8;
            const PLATE_DIVIDER = 1;
            const visible = containers.filter((container) => container.isVisible());
            const count = visible.length;
            // Un-hide the wrapper BEFORE measuring any 'auto' plate height below. The
            // wrapper is `display: none` while no plate is visible (count === 0), and an
            // ancestor's `display: none` zeroes its descendants' offsetHeight — so the
            // sponsored plate (the only `height: 'auto'` one), exactly when it is the
            // plate that flips the count 0 → 1, would otherwise be measured at 0 and
            // never reserve its padding-top, leaving it overlapping the chat content.
            this.floatingPlatesWrapper.classList.toggle('hide', count === 0);
            let platesHeight = 0;
            for (const container of visible) {
                platesHeight += container.height === 'auto' ? container.container.offsetHeight : container.height;
            }
            const floatingHeight = count > 0 ? platesHeight + Math.max(0, count - 1) * PLATE_DIVIDER + TOPBAR_GAP : 0;
            const reservedFloatingHeight = this.chat.container.classList.contains('is-search-active') ? 0 : floatingHeight;
            this.container.dataset.floating = '' + count;
            this.chat.container.style.setProperty('--pinned-floating-height', `calc(${reservedFloatingHeight}px + var(--topbar-floating-call-height) + var(--topbar-floating-audio-height))`);
            this.chat.updatePinnedFloatingHeight(reservedFloatingHeight);
        };
        this.listenerSetter = new ListenerSetter();
        this.menuButtons = [];
        this.buttonsToVerify = [];
    }
    construct() {
        // this.chat.log.error('Topbar construction');
        this.container = document.createElement('div');
        this.container.classList.add('sidebar-header', 'topbar', 'hide');
        this.container.dataset.floating = '0';
        // Preview mode swaps the back arrow for a close icon — the popup wires this up to its
        // own hide() via `chat.onPreviewClose`, and the folder back-unread badge is irrelevant
        // here (there's no folder navigation behind a floating preview).
        const backIcon = this.chat.isPreview ? 'close' : 'left';
        this.btnBack = ButtonIcon(`${backIcon} sidebar-close-button`, { noRipple: true });
        if (!this.chat.isPreview) {
            this.btnBackBadge = createBadge('span', 20, 'primary');
            this.btnBackBadge.classList.add('back-unread-badge');
            this.btnBack.append(this.btnBackBadge);
        }
        // * chat info section
        this.chatInfoContainer = document.createElement('div');
        this.chatInfoContainer.classList.add('chat-info-container');
        this.chatInfo = document.createElement('div');
        this.chatInfo.classList.add('chat-info');
        const person = this.person = document.createElement('div');
        person.classList.add('person');
        const content = document.createElement('div');
        content.classList.add('content');
        const top = document.createElement('div');
        top.classList.add('top');
        this.title = document.createElement('div');
        this.title.classList.add('user-title');
        top.append(this.title);
        const bottom = document.createElement('div');
        bottom.classList.add('bottom');
        if (this.subtitle) {
            bottom.append(this.subtitle);
        }
        content.append(top, bottom);
        person.append(content);
        this.chatInfo.append(person);
        // * chat utils section
        this.chatUtils = document.createElement('div');
        this.chatUtils.classList.add('chat-utils');
        this.plates = createTopbarPlates(this, this.chat, this.managers);
        if (this.menuButtons.length) {
            this.btnMore = ButtonMenuToggle({
                listenerSetter: this.listenerSetter,
                direction: 'bottom-left',
                buttons: this.menuButtons,
                positionPadding: { top: 7 },
                onOpenBefore: () => __awaiter(this, void 0, void 0, function* () {
                    const hasAutoDeleteButton = yield this.chat.canManageAutoDelete();
                    if (!hasAutoDeleteButton)
                        return;
                    const period = yield this.chat.getAutoDeletePeriod().then(ackedResult => ackedResult.result);
                    this.autoDeleteBtnMenuOptions.iconElement = createAutoDeleteIcon(period);
                }),
                onOpen: (e, element) => __awaiter(this, void 0, void 0, function* () {
                    var _a, _b;
                    const deleteButton = this.menuButtons[this.menuButtons.length - 1];
                    if (deleteButton === null || deleteButton === void 0 ? void 0 : deleteButton.element) {
                        const deleteButtonText = yield this.managers.appPeersManager.getDeleteButtonText(this.chat.monoforumThreadId || this.peerId);
                        deleteButton.element.lastChild.replaceWith(i18n(deleteButtonText));
                    }
                    (_b = (_a = this.autoDeleteBtnMenuOptions).onOpen) === null || _b === void 0 ? void 0 : _b.call(_a);
                }),
                onClose: () => {
                    var _a, _b;
                    (_b = (_a = this.autoDeleteBtnMenuOptions).onClose) === null || _b === void 0 ? void 0 : _b.call(_a);
                }
            });
        }
        this.chatUtils.append(...[
            // this.chatAudio ? this.chatAudio.divAndCaption.container : null,
            // this.pinnedMessage ? this.pinnedMessage.pinnedMessageContainer.divAndCaption.container : null,
            // btnJoin / btnMute / btnDirectMessages moved into the chat-input control plate (see input.ts).
            this.btnCall,
            this.btnGroupCall,
            this.btnGroupCallMenu,
            this.btnSearch,
            this.btnLogFilters,
            this.btnMore
        ].filter(Boolean));
        this.pushButtonToVerify(this.btnCall, this.verifyCallButton.bind(this, 'voice'));
        this.pushButtonToVerify(this.btnGroupCall, this.verifyVideoChatButton.bind(this, 'nonadmin'));
        this.pushButtonToVerify(this.btnGroupCallMenu, this.verifyRtmpButton.bind(this));
        // Preview keeps only the basic header — avatar + title + subtitle. The chat-utils
        // pane (search / menu buttons) and the floating-plates wrapper (call / pinned /
        // translation / action bar) are built so the rest of the JS can call methods on
        // them, but never attached to the live DOM tree. They sit detached, so nothing
        // visible leaks into the popup.
        this.chatInfoContainer.append(this.btnBack, this.chatInfo);
        if (!this.chat.isPreview)
            this.chatInfoContainer.append(this.chatUtils);
        this.container.append(this.chatInfoContainer);
        this.floatingPlatesWrapper = document.createElement('div');
        this.floatingPlatesWrapper.classList.add('topbar-floating-plates', 'hide');
        if (!this.chat.isPreview)
            this.container.append(this.floatingPlatesWrapper);
        if (this.pinnedMessage) {
            this.appendPinnedMessage(this.pinnedMessage);
        }
        this.plates.mount(this.floatingPlatesWrapper);
        // * construction end
        // * fix topbar overflow section
        this.listenerSetter.add(window)('resize', this.onResize);
        this.listenerSetter.add(mediaSizes)('changeScreen', this.onChangeScreen);
        attachClickEvent(this.container, (e) => {
            if (findUpClassName(e.target, 'topbar-search-container') ||
                !e.target.isConnected ||
                findUpClassName(e.target, 'chat-search-top')) {
                return;
            }
            const container = findUpClassName(e.target, 'pinned-container');
            blurActiveElement();
            if (container) {
                return;
            }
            else {
                const avatar = findUpAvatar(e.target);
                if (mediaSizes.activeScreen === ScreenSize.medium && document.body.classList.contains(LEFT_COLUMN_ACTIVE_CLASSNAME)) {
                    onBtnBackClick();
                }
                else if (avatar) {
                    if (avatar.classList.contains('has-stories')) {
                        return;
                    }
                    this.appSidebarRight.toggleSidebar(!document.body.classList.contains(RIGHT_COLUMN_ACTIVE_CLASSNAME));
                }
                else {
                    this.appSidebarRight.toggleSidebar(true);
                }
            }
        }, { listenerSetter: this.listenerSetter });
        const onBtnBackClick = (e) => {
            var _a, _b;
            if (e) {
                cancelEvent(e);
            }
            if (this.chat.isPreview) {
                (_b = (_a = this.chat).onPreviewClose) === null || _b === void 0 ? void 0 : _b.call(_a);
                return;
            }
            if (this.chat.type === ChatType.Search) {
                this.chat.resetSearch();
                return;
            }
            this.chat.pop();
        };
        attachClickEvent(this.btnBack, onBtnBackClick, { listenerSetter: this.listenerSetter });
    }
    pushButtonToVerify(element, verify) {
        if (!element) {
            return;
        }
        element.classList.add('hide');
        this.buttonsToVerify.push({ element, verify });
    }
    constructUtils() {
        this.autoDeleteBtnMenuOptions = createSubmenuTrigger({
            options: {
                text: 'AutoDeleteMessagesShort',
                separatorDown: true,
                verify: this.chat.canManageAutoDelete
            },
            createSubmenu: this.createAutoDeleteSubmenu.bind(this),
            direction: 'left-start'
        });
        const onBoostClick = () => openBoosts({ peerId: this.peerId, slider: this.appSidebarRight });
        const getBotAddToChatAction = () => this.peerId.isUser() && getAddBotToChatAction(this.chat.peer, this.chat.fullPeer());
        const onAddBotToChat = () => showAddBotToChat({ botId: this.peerId.toUserId() });
        const verifyAddBotToChat = (text) => () => { var _a; return ((_a = getBotAddToChatAction()) === null || _a === void 0 ? void 0 : _a.text) === text; };
        this.menuButtons = [this.autoDeleteBtnMenuOptions, {
                icon: 'search',
                text: 'Search',
                onClick: () => {
                    this.chat.initSearch();
                },
                verify: () => mediaSizes.isMobile
            }, {
                icon: 'filter',
                text: 'FilterActions',
                onClick: () => {
                    this.onFilterActionsClick();
                },
                verify: () => mediaSizes.isMobile && this.chat.type === ChatType.Logs
            }, /* {
              icon: 'pinlist',
              text: 'Pinned Messages',
              onClick: () => this.openPinned(false),
              verify: () => mediaSizes.isMobile
            }, */
            {
                icon: 'mute',
                text: 'ChatList.Context.Mute',
                onClick: this.onMuteClick,
                verify: () => __awaiter(this, void 0, void 0, function* () { return this.chat.type === ChatType.Chat && !this.chat.monoforumThreadId && rootScope.myId !== this.peerId && !(yield this.managers.appNotificationsManager.isPeerLocalMuted({ peerId: this.peerId, respectType: false, threadId: this.chat.threadId })); })
            }, {
                icon: 'unmute',
                text: 'ChatList.Context.Unmute',
                onClick: this.onUnmuteClick,
                verify: () => this.chat.type === ChatType.Chat && !this.chat.monoforumThreadId && rootScope.myId !== this.peerId && this.managers.appNotificationsManager.isPeerLocalMuted({ peerId: this.peerId, respectType: false, threadId: this.chat.threadId })
            }, {
                icon: 'comments',
                text: 'ViewDiscussion',
                onClick: () => {
                    const middleware = this.chat.bubbles.getMiddleware();
                    Promise.resolve(this.managers.appProfileManager.getChannelFull(this.peerId.toChatId())).then((channelFull) => {
                        if (middleware() && channelFull.linked_chat_id) {
                            this.chat.appImManager.setInnerPeer({
                                peerId: channelFull.linked_chat_id.toPeerId(true)
                            });
                        }
                    });
                },
                verify: () => __awaiter(this, void 0, void 0, function* () {
                    const chatFull = yield this.managers.appProfileManager.getCachedFullChat(this.peerId.toChatId());
                    return this.chat.type === ChatType.Chat && !!(chatFull === null || chatFull === void 0 ? void 0 : chatFull.linked_chat_id);
                })
            }, {
                icon: 'phone',
                text: 'Call',
                onClick: this.onCallClick.bind(this, 'voice'),
                verify: this.verifyCallButton.bind(this, 'voice')
            }, {
                icon: 'videocamera',
                text: 'VideoCall',
                onClick: this.onCallClick.bind(this, 'video'),
                verify: this.verifyCallButton.bind(this, 'video')
            }, {
                icon: 'videochat',
                text: 'PeerInfo.Action.LiveStream',
                onClick: this.onJoinGroupCallClick,
                verify: this.verifyVideoChatButton.bind(this, 'broadcast')
            }, {
                icon: 'videochat',
                text: 'PeerInfo.Action.VoiceChat',
                onClick: this.onJoinGroupCallClick,
                verify: this.verifyVideoChatButton.bind(this, 'group')
            }, {
                icon: 'topics',
                text: 'TopicViewAsTopics',
                onClick: () => {
                    this.chat.appImManager.toggleViewAsMessages(this.peerId, false);
                },
                verify: () => __awaiter(this, void 0, void 0, function* () {
                    // the flag outlives the forum it was set for, so ask the peer too
                    if (!apiManagerProxy.isForum(this.peerId)) {
                        return false;
                    }
                    const dialog = yield this.managers.appMessagesManager.getDialogOnly(this.peerId);
                    return !!(dialog && dialog.pFlags.view_forum_as_messages);
                })
            }, {
                icon: 'topics',
                text: 'SavedViewAsChats',
                onClick: () => {
                    this.chat.appImManager.toggleViewAsMessages(this.peerId, false);
                },
                verify: () => this.peerId === rootScope.myId && !this.chat.threadId && !this.chat.appSettings.savedAsForum
            }, {
                icon: 'message',
                text: 'ChannelDirectMessages.ViewChats',
                onClick: () => {
                    appDialogsManager.toggleForumTabByPeerId(this.peerId, true);
                },
                verify: () => this.chat.isMonoforum && !this.chat.monoforumThreadId && this.chat.canManageDirectMessages && !mediaSizes.isLessThanFloatingLeftSidebar && !appDialogsManager.hasForumOpenFor(this.peerId)
            }, {
                icon: 'select',
                text: 'Chat.Menu.SelectMessages',
                onClick: () => {
                    const selection = this.chat.selection;
                    selection.toggleSelection(true, true);
                    if (this.chat.appSettings.chatContextMenuHintWasShown) {
                        return;
                    }
                    const original = selection.toggleByElement.bind(selection);
                    selection.toggleByElement = (bubble) => __awaiter(this, void 0, void 0, function* () {
                        this.chat.setAppSettings('chatContextMenuHintWasShown', true);
                        toastNew({ langPackKey: 'Chat.Menu.Hint' });
                        selection.toggleByElement = original;
                        selection.toggleByElement(bubble);
                    });
                },
                verify: () => !this.chat.selection.isSelecting && !!this.chat.bubbles.getRenderedLength() && !(this.chat.type === ChatType.Logs)
            }, {
                icon: 'select',
                text: 'Chat.Menu.ClearSelection',
                onClick: () => {
                    this.chat.selection.cancelSelection();
                },
                verify: () => this.chat.selection.isSelecting
            }, {
                icon: 'adduser',
                text: 'AddContact',
                onClick: () => {
                    this.addContact();
                },
                verify: () => __awaiter(this, void 0, void 0, function* () { return !this.chat.isBot && (this.chat.monoforumThreadId || this.peerId).isUser() && !(yield this.managers.appPeersManager.isContact(this.chat.monoforumThreadId || this.peerId)); })
            }, {
                icon: 'adduser',
                text: 'AddToGroup',
                onClick: onAddBotToChat,
                verify: verifyAddBotToChat('AddToGroup')
            }, {
                icon: 'adduser',
                text: 'BotAddToGroupOrChannel',
                onClick: onAddBotToChat,
                verify: verifyAddBotToChat('BotAddToGroupOrChannel')
            }, {
                icon: 'adduser',
                text: 'AddToChannel',
                onClick: onAddBotToChat,
                verify: verifyAddBotToChat('AddToChannel')
            }, {
                icon: 'forward',
                text: 'ShareContact',
                onClick: () => {
                    const contactPeerId = this.peerId;
                    showSharingPickerPopup({
                        onSelect: (chosen) => __awaiter(this, void 0, void 0, function* () {
                            const { peerId, monoforumThreadId } = chosen[0];
                            const preparedPaymentResult = yield PaidMessagesInterceptor.prepareStarsForPayment({ messageCount: 1, peerId });
                            if (preparedPaymentResult === PAYMENT_REJECTED)
                                throw new Error();
                            const send = () => {
                                this.managers.appMessagesManager.sendContact({ peerId, contactPeerId, confirmedPaymentResult: preparedPaymentResult, monoforumThreadId });
                                this.chat.appImManager.setInnerPeer({ peerId });
                            };
                            if (preparedPaymentResult)
                                return void send();
                            return new Promise((resolve, reject) => {
                                PopupElement.createPopup(PopupPeer, '', {
                                    titleLangKey: 'SendMessageTitle',
                                    descriptionLangKey: 'SendContactToGroupText',
                                    descriptionLangArgs: [new PeerTitle({ peerId, dialog: true }).element],
                                    buttons: [{
                                            langKey: 'Send',
                                            callback: () => __awaiter(this, void 0, void 0, function* () {
                                                resolve();
                                                send();
                                            })
                                        }, {
                                            langKey: 'Cancel',
                                            callback: () => {
                                                reject();
                                            },
                                            isCancel: true
                                        }],
                                    peerId,
                                    overlayClosable: true
                                }).show();
                            });
                        })
                    });
                },
                verify: () => __awaiter(this, void 0, void 0, function* () { return rootScope.myId !== this.peerId && this.peerId.isUser() && (yield this.managers.appPeersManager.isContact(this.peerId)) && !!(yield this.managers.appUsersManager.getUser(this.peerId.toUserId())).phone; })
            }, {
                icon: 'gift',
                text: 'Chat.Menu.SendGift',
                onClick: () => PopupElement.createPopup(PopupSendGift, { peerId: this.peerId }),
                verify: () => __awaiter(this, void 0, void 0, function* () {
                    return (this.chat.isChannel || (this.chat.peerId.isUser() && !this.chat.isBot && (yield this.managers.appUsersManager.isRegularUser(this.peerId)))) && !(this.chat.type === ChatType.Logs);
                })
            }, {
                icon: 'message',
                text: 'ChannelDirectMessages.Manage',
                onClick: () => this.onDirectMessagesClick(),
                verify: () => this.chat.isChannel && this.chat.canManageDirectMessages && !this.chat.isMonoforum && !!this.chat.peer.linked_monoforum_id && this.chat.type !== ChatType.Logs
            }, {
                icon: 'statistics',
                text: 'Statistics',
                onClick: () => {
                    this.appSidebarRight.createTab(AppStatisticsTab).open(this.peerId.toChatId());
                    this.appSidebarRight.toggleSidebar(true);
                },
                verify: () => !this.chat.monoforumThreadId && this.managers.appProfileManager.canViewStatistics(this.peerId)
            }, {
                icon: 'addboost',
                text: 'BoostChannel',
                onClick: onBoostClick,
                verify: () => __awaiter(this, void 0, void 0, function* () { return this.chat.isBroadcast; })
            }, {
                icon: 'addboost',
                text: 'BoostGroup',
                onClick: onBoostClick,
                verify: () => __awaiter(this, void 0, void 0, function* () { return this.chat.isMegagroup; })
            }, {
                icon: 'bots',
                text: 'Settings',
                onClick: () => {
                    // [ ] Bot with paid stars?
                    this.managers.appMessagesManager.sendText({ peerId: this.peerId, text: '/settings' });
                },
                verify: () => __awaiter(this, void 0, void 0, function* () {
                    var _a;
                    try {
                        const attachMenuBot = yield this.managers.appAttachMenuBotsManager.getAttachMenuBot(this.peerId.toUserId());
                        return !!((_a = attachMenuBot === null || attachMenuBot === void 0 ? void 0 : attachMenuBot.pFlags) === null || _a === void 0 ? void 0 : _a.has_settings);
                    }
                    catch (err) {
                        return false;
                    }
                })
            }, {
                icon: 'premium_translate',
                text: 'Translate',
                onClick: () => {
                    this.managers.appTranslationsManager.togglePeerTranslations(this.peerId, false).then(() => {
                        if (this.chat.peerTranslation.canTranslate()) {
                            this.chat.peerTranslation.toggle(true);
                        }
                    });
                },
                verify: () => __awaiter(this, void 0, void 0, function* () {
                    if (!this.chat.peerTranslation.areTranslationsAvailable()) {
                        return false;
                    }
                    const fullPeer = yield this.managers.appProfileManager.getCachedProfileByPeerId(this.peerId);
                    return fullPeer && 'pFlags' in fullPeer && !!fullPeer.pFlags.translations_disabled;
                })
            }, {
                icon: 'lock',
                text: 'BlockUser',
                onClick: () => {
                    this.blockUser();
                },
                verify: () => __awaiter(this, void 0, void 0, function* () {
                    var _a;
                    if (!this.peerId.isUser())
                        return false;
                    const userFull = yield this.managers.appProfileManager.getCachedFullUser(this.peerId.toUserId());
                    return this.peerId !== rootScope.myId && userFull && !((_a = userFull.pFlags) === null || _a === void 0 ? void 0 : _a.blocked);
                })
            }, {
                icon: 'lockoff',
                text: 'Unblock',
                onClick: () => {
                    this.managers.appUsersManager.toggleBlock(this.peerId, false).then(() => {
                        toastNew({ langPackKey: 'UserUnblocked' });
                    });
                },
                verify: () => __awaiter(this, void 0, void 0, function* () {
                    var _a;
                    const userFull = yield this.managers.appProfileManager.getCachedFullUser(this.peerId.toUserId());
                    return !!((_a = userFull === null || userFull === void 0 ? void 0 : userFull.pFlags) === null || _a === void 0 ? void 0 : _a.blocked);
                })
            }, {
                icon: 'sharingoff',
                text: 'DisableSharing',
                onClick: () => {
                    if (!rootScope.premium) {
                        PopupPremium.show({ feature: 'pm_noforwards' });
                        return;
                    }
                    const cb = () => this.managers.appProfileManager.toggleNoForwards(this.peerId, true);
                    if (this.chat.appSettings.seenTooltips.noForwards) {
                        cb();
                    }
                    else {
                        showNoForwardsPopup(() => {
                            setAppSettings('seenTooltips', 'noForwards', true);
                            cb();
                        });
                    }
                },
                verify: () => __awaiter(this, void 0, void 0, function* () {
                    if (!this.peerId.isUser() || this.peerId === rootScope.myId || this.chat.isBot)
                        return false;
                    const userFull = this.chat.fullPeer();
                    if (!userFull)
                        return false;
                    return !userFull.pFlags.noforwards_my_enabled && !userFull.pFlags.noforwards_peer_enabled;
                })
            }, {
                icon: 'sharingon',
                text: 'EnableSharing',
                onClick: () => __awaiter(this, void 0, void 0, function* () {
                    const userFull = this.chat.fullPeer();
                    const { peerId } = this;
                    if (userFull.pFlags.noforwards_peer_enabled) {
                        yield confirmationPopup({
                            titleLangKey: 'EnableSharing',
                            descriptionLangKey: 'EnableSharingCaption',
                            descriptionLangArgs: [new PeerTitle({ peerId }).element],
                            button: {
                                langKey: 'SendRequest'
                            }
                        });
                    }
                    this.managers.appProfileManager.toggleNoForwards(peerId, false);
                }),
                verify: () => __awaiter(this, void 0, void 0, function* () {
                    var _a, _b;
                    if (!this.peerId.isUser() || this.peerId === rootScope.myId || this.chat.isBot)
                        return false;
                    const userFull = this.chat.fullPeer();
                    if (!userFull)
                        return false;
                    return !!(((_a = userFull === null || userFull === void 0 ? void 0 : userFull.pFlags) === null || _a === void 0 ? void 0 : _a.noforwards_my_enabled) || ((_b = userFull === null || userFull === void 0 ? void 0 : userFull.pFlags) === null || _b === void 0 ? void 0 : _b.noforwards_peer_enabled));
                })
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
                icon: 'clipboard',
                text: 'CompactDiffView',
                onClick: wrapAsyncClickHandler(() => __awaiter(this, void 0, void 0, function* () {
                    if (!this.chat.popIfMoreThanOne()) {
                        yield this.chat.setPeer({ peerId: this.peerId });
                    }
                    setAppSettings('logsDiffView', true);
                    // awaiting this doesn't help
                    this.appSidebarRight.toggleSidebar(true, true);
                    if (liteMode.isAvailable('animations'))
                        yield pause(100);
                    this.appSidebarRight.createTab(AppAdminRecentActionsTab).open({
                        channelId: this.peerId.toChatId(),
                        isBroadcast: this.chat.isBroadcast
                    });
                })),
                verify: () => this.chat.type === ChatType.Logs
            }, {
                icon: 'flag',
                text: 'ReportChat',
                onClick: () => {
                    showPeerReport(this.peerId);
                },
                verify: this.verifyIfCanReportChat
            }, {
                icon: 'delete',
                danger: true,
                text: 'Delete',
                onClick: () => {
                    PopupElement.createPopup(PopupDeleteDialog, this.chat.monoforumThreadId || this.peerId, undefined, undefined, this.chat.threadId, this.chat.monoforumThreadId ? this.peerId : undefined);
                },
                verify: this.verifyIfCanDeleteChat
            }];
        this.btnSearch = ButtonIcon('search');
        this.attachClickEvent(this.btnSearch, (e) => {
            this.chat.initSearch();
        }, true);
        this.btnLogFilters = ButtonIcon('filter');
        this.attachClickEvent(this.btnLogFilters, () => {
            this.onFilterActionsClick();
        });
    }
    addContact() {
        if (!this.appSidebarRight.isTabExists(AppEditContactTab)) {
            this.appSidebarRight.createTab(AppEditContactTab).open(this.peerId);
            this.appSidebarRight.toggleSidebar(true);
        }
    }
    blockUser(showReport, showDelete, onConfirmed) {
        return __awaiter(this, void 0, void 0, function* () {
            const peerId = this.peerId;
            const checkboxes = [
                showReport && {
                    text: 'DeleteReportSpam',
                    checked: true
                },
                showDelete && {
                    text: 'DeleteThisChat',
                    checked: true
                }
            ];
            const checked = yield confirmationPopup({
                peerId,
                titleLangKey: 'BlockUser',
                descriptionLangKey: 'AreYouSureBlockContact2',
                descriptionLangArgs: [new PeerTitle({ peerId }).element],
                button: {
                    langKey: 'BlockUser',
                    isDanger: true
                },
                checkboxes: checkboxes.filter(Boolean)
            });
            const [reportSpam, deleteChat] = Array.isArray(checked) ? checked : [];
            const promise = Promise.all([
                reportSpam && this.managers.appMessagesManager.reportSpam(peerId),
                deleteChat && this.managers.appMessagesManager.flushHistory({ peerId, justClear: false, revoke: true }),
                this.managers.appUsersManager.toggleBlock(peerId, true)
            ]);
            onConfirmed === null || onConfirmed === void 0 ? void 0 : onConfirmed(promise);
            yield promise;
            toastNew({ langPackKey: 'UserBlocked' });
        });
    }
    attachClickEvent(el, cb, noBlur) {
        attachClickEvent(el, (e) => {
            cancelEvent(e);
            !noBlur && blurActiveElement();
            cb(e);
        }, { listenerSetter: this.listenerSetter });
    }
    onCallClick(type) {
        this.chat.appImManager.callUser(this.peerId.toUserId(), type);
    }
    get peerId() {
        return this.chat.peerId;
    }
    constructPeerHelpers() {
        this.subtitle = document.createElement('div');
        this.subtitle.classList.add('info');
        this.pinnedMessage = createChatPinnedMessage(this, this.chat, this.managers);
        this.btnCall = ButtonIcon('phone');
        this.btnGroupCall = ButtonIcon('videochat');
        this.btnGroupCallMenu = ButtonMenuToggle({
            listenerSetter: this.listenerSetter,
            direction: 'bottom-left',
            buttons: [{
                    icon: 'videochat',
                    text: 'Rtmp.Topbar.StartVideoChat',
                    onClick: this.onJoinGroupCallClick
                }, {
                    icon: 'link',
                    text: 'Rtmp.Topbar.StreamWith',
                    onClick: () => {
                        PopupElement.createPopup(RtmpStartStreamPopup, { peerId: this.peerId }).show();
                    },
                    verify: () => IS_LIVE_STREAM_SUPPORTED
                }],
            icon: 'videochat'
        });
        this.attachClickEvent(this.btnCall, this.onCallClick.bind(this, 'voice'));
        this.attachClickEvent(this.btnGroupCall, this.onJoinGroupCallClick);
        this.listenerSetter.add(rootScope)('folder_unread', (folder) => {
            if (!this.btnBackBadge || folder.id !== FOLDER_ID_ALL) {
                return;
            }
            const size = folder.unreadUnmutedPeerIds.size;
            setBadgeContent(this.btnBackBadge, size ? '' + formatNumber(size, 1) : '');
            // this.btnBack.classList.remove('tgico-left', 'tgico-previous');
            // this.btnBack.classList.add(size ? 'tgico-previous' : 'tgico-left');
        });
        this.listenerSetter.add(rootScope)('chat_update', (chatId) => {
            if (this.peerId === chatId.toPeerId(true)) {
                const chat = this.chat.peer /*  | Chat */;
                if (!chat.pFlags.broadcast) {
                    return;
                }
                this.verifyButtons();
            }
        });
        this.listenerSetter.add(rootScope)('peer_full_update', (peerId) => {
            if (this.peerId === peerId) {
                this.verifyButtons();
            }
        });
        this.listenerSetter.add(rootScope)('chat_requests', ({ chatId, recentRequesters, requestsPending }) => {
            if (this.peerId !== chatId.toPeerId(true)) {
                return;
            }
            const middleware = this.chat.bubbles.getMiddleware();
            this.plates.requests.set(this.peerId, recentRequesters.map((userId) => userId.toPeerId(false)), requestsPending).then((callback) => {
                if (!middleware()) {
                    return;
                }
                callback();
            });
        });
        this.listenerSetter.add(rootScope)('peer_settings', (_a) => __awaiter(this, [_a], void 0, function* ({ peerId, settings }) {
            if (this.peerId !== peerId) {
                return;
            }
            const callback = this.plates.actions.set(peerId, settings);
            callback();
        }));
        this.listenerSetter.add(rootScope)('chat_automation_update', (connectedBot) => {
            this.plates.automation.handleConnectedBotUpdate(connectedBot === null || connectedBot === void 0 ? void 0 : connectedBot.bot_id);
        });
        this.listenerSetter.add(rootScope)('right_sidebar_toggle', () => {
            this.setFloating(); // * to calculate sponsored height
        });
        this.chat.addEventListener('setPeer', (mid, isTopMessage) => {
            const middleware = this.chat.bubbles.getMiddleware();
            if (!middleware() || !this.pinnedMessage)
                return;
            this.pinnedMessage.setUserHidden(!!this.chat.appState.hiddenPinnedMessages[this.chat.peerId]);
            if (isTopMessage) {
                this.pinnedMessage.unsetScrollDownListener();
                this.pinnedMessage.testMid(mid, 0); // * because slider will not let get bubble by document.elementFromPoint
            }
            else if (!this.pinnedMessage.isLocked()) {
                this.pinnedMessage.handleFollowingPinnedMessage();
                this.pinnedMessage.testMid(mid);
            }
        });
        this.listenerSetter.add(rootScope)('peer_pinned_messages', ({ peerId, mids }) => {
            if (this.chat.type !== ChatType.Pinned || peerId !== this.peerId) {
                return;
            }
            if (mids) {
                this.setTitle();
            }
        });
        this.listenerSetter.add(rootScope)('monoforum_dialogs_update', (_a) => __awaiter(this, [_a], void 0, function* ({ dialogs }) {
            if (!this.chat.isMonoforum || !this.chat.monoforumThreadId)
                return;
            const found = dialogs.find(dialog => dialog.parentPeerId === this.chat.peerId && dialog.peerId === this.chat.monoforumThreadId);
            if (!found)
                return;
            const callback = yield (yield this.plates.removeFee.setPeerId(this.chat.peerId)).result;
            callback();
        }));
        this.listenerSetter.add(rootScope)('auto_delete_period_update', ({ peerId, period }) => {
            if (peerId !== this.peerId || this.chat.type !== ChatType.Chat)
                return;
            this.avatar.setAutoDeletePeriod(period);
        });
        return this;
    }
    openPinned(byCurrent) {
        this.chat.appImManager.setInnerPeer({
            peerId: this.peerId,
            lastMsgId: byCurrent ? +this.pinnedMessage.container.dataset.mid : 0,
            type: ChatType.Pinned
        });
    }
    destroy() {
        var _a, _b, _c, _d, _e;
        // this.chat.log.error('Topbar destroying');
        this.listenerSetter.removeAll();
        (_a = this.status) === null || _a === void 0 ? void 0 : _a.destroy();
        (_b = this.titleMiddlewareHelper) === null || _b === void 0 ? void 0 : _b.destroy();
        (_c = this.avatarMiddlewareHelper) === null || _c === void 0 ? void 0 : _c.destroy();
        (_d = this.pinnedMessage) === null || _d === void 0 ? void 0 : _d.destroy();
        (_e = this.plates) === null || _e === void 0 ? void 0 : _e.destroy();
        delete this.pinnedMessage;
        delete this.plates;
    }
    cleanup() {
        if (!this.chat.peerId) {
            this.container.classList.add('hide');
        }
    }
    appendPinnedMessage(pinnedMessage) {
        const container = pinnedMessage.container;
        if (this.pinnedMessage && this.pinnedMessage !== pinnedMessage) {
            this.pinnedMessage.container.replaceWith(container);
        }
        else {
            this.floatingPlatesWrapper.prepend(container);
        }
    }
    /**
     * Prepare the pinned-message plate for the chat's current peer. Called
     * from `finishPeerChange` alongside the other plates (after
     * `onChangePeer` has updated `messagesStorageKey` / `this.type` /
     * etc), so peer-derived lookups inside `prepareInitial` already point
     * at the new peer.
     *
     * Does NOT touch the DOM — the change is staged into
     * `pendingPinnedSetup` and applied atomically by
     * `revealPreparedPinnedMessage` right before bubbles mount, so plate
     * and bubbles paint in the same frame.
     *
     * Idempotent per peerId. Returns the `prepareInitial` promise (if
     * any) so callers can await content readiness in parallel with the
     * other `finishPeerChange` promises.
     */
    setupPinnedMessageForPeer() {
        var _a, _b;
        const peerId = this.chat.peerId;
        if (this.pinnedMessageSetupForPeerId === peerId) {
            return ((_a = this.pendingPinnedSetup) === null || _a === void 0 ? void 0 : _a.kind) === 'install' ?
                this.pendingPinnedSetup.prepareInitialPromise :
                undefined;
        }
        this.pinnedMessageSetupForPeerId = peerId;
        // Drop an orphaned pending plate from an even earlier peer change.
        if (((_b = this.pendingPinnedSetup) === null || _b === void 0 ? void 0 : _b.kind) === 'install') {
            this.pendingPinnedSetup.newPlate.destroy();
        }
        this.pendingPinnedSetup = null;
        const isPinnedMessagesNeeded = this.chat.isPinnedMessagesNeeded();
        const wantsPlate = isPinnedMessagesNeeded || this.chat.type === ChatType.Discussion;
        if (!wantsPlate) {
            if (this.pinnedMessage) {
                this.pendingPinnedSetup = { kind: 'destroy' };
            }
            return;
        }
        const newPlate = createChatPinnedMessage(this, this.chat, this.managers);
        let prepareInitialPromise;
        if (this.chat.type === ChatType.Discussion) {
            newPlate.setStaticMessage(this.chat.threadId);
        }
        else {
            newPlate.setUserHidden(!!this.chat.appState.hiddenPinnedMessages[peerId]);
            const savedPosition = this.chat.appImManager.getChatSavedPosition(this.chat);
            const cachedFull = untrack(() => this.chat.fullPeer());
            // Prefer the full saved plate state (mid + index + count) so the
            // plate restores exactly the view the user left on — including the
            // pin-list border indicator and counter. Fall back to fullPeer's
            // `pinned_msg_id`, which is always the newest pin (index 0).
            const pinnedMessageId = cachedFull && 'pinned_msg_id' in cachedFull ?
                cachedFull.pinned_msg_id :
                undefined;
            const hint = (savedPosition === null || savedPosition === void 0 ? void 0 : savedPosition.pinnedMessages) ||
                (pinnedMessageId ? { mid: pinnedMessageId, index: 0, count: 1 } : undefined);
            if (hint) {
                prepareInitialPromise = newPlate.prepareInitial(hint);
            }
        }
        this.pendingPinnedSetup = { kind: 'install', newPlate, prepareInitialPromise };
        return prepareInitialPromise;
    }
    /**
     * Apply the deferred plate change synchronously. Called from the
     * `finishPeerChange` sync callback, *after* `Promise.all(promises)`
     * already awaited `prepareInitialPromise` — so the new plate's content
     * is in the DOM by now. The install + reveal lands in the same task as
     * the surrounding bubbles work, painting together.
     */
    revealPreparedPinnedMessage() {
        var _a;
        const pending = this.pendingPinnedSetup;
        if (!pending) {
            (_a = this.pinnedMessage) === null || _a === void 0 ? void 0 : _a.revealPrepared();
            return;
        }
        this.pendingPinnedSetup = null;
        const old = this.pinnedMessage;
        if (pending.kind === 'install') {
            this.appendPinnedMessage(pending.newPlate);
            this.pinnedMessage = pending.newPlate;
            pending.newPlate.revealPrepared();
        }
        else {
            this.pinnedMessage = undefined;
        }
        old === null || old === void 0 ? void 0 : old.destroy();
        this.setFloating();
    }
    finishPeerChange(options) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            const { peerId, threadId, monoforumThreadId } = this.chat;
            const { middleware } = options;
            let newAvatar, newAvatarMiddlewareHelper;
            const isSaved = this.chat.type === ChatType.Saved;
            const needArrowBack = this.chat.type === ChatType.Search;
            if ([ChatType.Chat, ChatType.Static, ChatType.Logs].includes(this.chat.type) || isSaved) {
                const usePeerId = monoforumThreadId || (isSaved ? threadId : peerId);
                const useThreadId = isSaved ? undefined : threadId;
                const avatar = this.avatar;
                if (!avatar ||
                    avatar.node.dataset.peerId.toPeerId() !== usePeerId ||
                    avatar.node.dataset.threadId !== (useThreadId ? '' + useThreadId : undefined) ||
                    peerId === rootScope.myId) {
                    newAvatar = avatarNew({
                        middleware: (newAvatarMiddlewareHelper = getMiddleware()).get(),
                        isDialog: true,
                        size: 40,
                        peerId: usePeerId,
                        threadId: useThreadId,
                        wrapOptions: { customEmojiSize: makeMediaSize(30, 30) },
                        withStories: true,
                        withVideoAvatar: true,
                        meAsNotes: isSaved
                    });
                    newAvatar.node.classList.add('person-avatar');
                }
                else {
                    newAvatar = this.avatar;
                }
            }
            (_a = this.status) === null || _a === void 0 ? void 0 : _a.destroy();
            const status = this.status = this.createStatus();
            const promises = [
                this.managers.appPeersManager.isBroadcast(peerId),
                this.managers.appPeersManager.isAnyChat(peerId),
                peerId.isAnyChat() ? this.chat.peer : undefined,
                newAvatar === null || newAvatar === void 0 ? void 0 : newAvatar.readyThumbPromise,
                this.setTitleManual(),
                status === null || status === void 0 ? void 0 : status.prepare(true),
                modifyAckedPromise(this.plates.requests.setPeerId(peerId)),
                modifyAckedPromise(this.plates.actions.setPeerId(peerId)),
                modifyAckedPromise(this.plates.removeFee.setPeerId(peerId)),
                this.chat.type === ChatType.Chat ? yield modifyAckedPromise(this.chat.getAutoDeletePeriod()) : undefined,
                this.setupPinnedMessageForPeer()
            ];
            const [isBroadcast, isAnyChat, chat, _, setTitleCallback, setStatusCallback, setRequestsCallback, setActionsCallback, setChatRemoveFeeCallback, autoDeletePeriod, _pinnedReady] = yield Promise.all(promises);
            if (!middleware() && newAvatarMiddlewareHelper) {
                newAvatarMiddlewareHelper.destroy();
            }
            return () => {
                var _a, _b;
                const canHaveSomeButtons = !(this.chat.type === ChatType.Pinned || this.chat.type === ChatType.Scheduled || this.chat.type === ChatType.Static || this.chat.type === ChatType.Logs);
                const canHaveSearch = canHaveSomeButtons || this.chat.type === ChatType.Logs;
                if (this.btnSearch) {
                    this.btnSearch.classList.toggle('hide', !canHaveSearch);
                }
                if (this.btnLogFilters) {
                    this.btnLogFilters.classList.toggle('hide', this.chat.type !== ChatType.Logs);
                }
                if (this.avatar !== newAvatar) {
                    if (newAvatar) {
                        this.person.prepend(newAvatar.node);
                    }
                    if (this.avatar) {
                        this.avatarMiddlewareHelper.destroy();
                        this.avatar.node.remove();
                    }
                    this.avatar = newAvatar;
                    this.avatarMiddlewareHelper = newAvatarMiddlewareHelper;
                    this.container.classList.toggle('has-avatar', !!newAvatar);
                }
                callbackify(autoDeletePeriod === null || autoDeletePeriod === void 0 ? void 0 : autoDeletePeriod.result, (value) => {
                    var _a;
                    (_a = this.avatar) === null || _a === void 0 ? void 0 : _a.setAutoDeletePeriod(value);
                });
                this.verifyButtons();
                const canHaveMore = canHaveSomeButtons || this.chat.type === ChatType.Logs;
                if (this.btnMore) {
                    this.btnMore.classList.toggle('hide', !canHaveMore);
                }
                this.revealPreparedPinnedMessage();
                setTitleCallback();
                setStatusCallback === null || setStatusCallback === void 0 ? void 0 : setStatusCallback();
                this.subtitle.classList.toggle('hide', !setStatusCallback);
                this.container.classList.remove('hide');
                if (setRequestsCallback.result instanceof Promise) {
                    this.plates.requests.unset(peerId);
                }
                if (setActionsCallback.result instanceof Promise) {
                    this.plates.actions.unset(peerId);
                }
                if (setChatRemoveFeeCallback.result instanceof Promise) {
                    this.plates.removeFee.hide();
                }
                (_a = this.plates.live) === null || _a === void 0 ? void 0 : _a.setPeerId(peerId);
                (_b = this.plates.groupCall) === null || _b === void 0 ? void 0 : _b.setPeerId(peerId);
                this.plates.translation.setPeerId(peerId);
                this.plates.sponsored.setPeerId(peerId);
                callbackify(setRequestsCallback.result, (callback) => {
                    if (!middleware()) {
                        return;
                    }
                    callback();
                });
                callbackify(setActionsCallback.result, (callback) => {
                    if (!middleware()) {
                        return;
                    }
                    callback();
                });
                callbackify(setChatRemoveFeeCallback.result, (callback) => {
                    if (!middleware()) {
                        return;
                    }
                    callback();
                });
                this.container.classList.toggle('show-back-button', needArrowBack);
            };
        });
    }
    setTitleManual(count) {
        return __awaiter(this, void 0, void 0, function* () {
            const { peerId, threadId, monoforumThreadId } = this.chat;
            let titleEl, icons;
            const oldMiddlewareHelper = this.titleMiddlewareHelper;
            oldMiddlewareHelper === null || oldMiddlewareHelper === void 0 ? void 0 : oldMiddlewareHelper.destroy();
            const middlewareHelper = this.titleMiddlewareHelper = getMiddleware();
            const middleware = middlewareHelper.get();
            if (this.chat.type === ChatType.Pinned) {
                if (count === undefined)
                    titleEl = i18n('Loading');
                else
                    titleEl = i18n('PinnedMessagesCount', [count]);
                if (count === undefined) {
                    this.managers.appMessagesManager.getSearchCounters(peerId, [{ _: 'inputMessagesFilterPinned' }], false).then((result) => {
                        if (!middleware())
                            return;
                        const count = result[0].count;
                        this.setTitle(count);
                        // ! костыль х2, это нужно делать в другом месте
                        if (!count) {
                            this.chat.appImManager.setPeer(); // * close tab
                            // ! костыль, это скроет закреплённые сообщения сразу, вместо того, чтобы ждать пока анимация перехода закончится
                            const originalChat = this.chat.appImManager.chat;
                            if (originalChat.topbar.pinnedMessage) {
                                originalChat.topbar.pinnedMessage.setHidden(true);
                            }
                        }
                    });
                }
            }
            else if (this.chat.type === ChatType.Scheduled) {
                titleEl = i18n(peerId === rootScope.myId ? 'Reminders' : 'ScheduledMessages');
            }
            else if (this.chat.type === ChatType.Discussion) {
                const el = this.messagesCounter({
                    middleware,
                    key: 'Chat.Title.Comments',
                    minusFirst: this.chat.isForum
                });
                if (count === undefined) {
                    const historyStorage = this.chat.getHistoryStorage();
                    if (!middleware())
                        return;
                    el.compareAndUpdate(typeof (historyStorage.count) !== 'number' ?
                        { key: 'Loading', args: undefined } :
                        { args: [historyStorage.count - (this.chat.isForum ? 1 : 0)] });
                }
                titleEl = el.element;
            }
            else if (this.chat.type === ChatType.Chat || this.chat.type === ChatType.Saved || this.chat.type === ChatType.Static || this.chat.type === ChatType.Logs) {
                const usePeerId = monoforumThreadId || (this.chat.type === ChatType.Saved ? threadId : peerId);
                [titleEl /* , icons */] = yield Promise.all([
                    wrapPeerTitle({
                        peerId: usePeerId,
                        dialog: true,
                        withIcons: !threadId,
                        threadId: threadId,
                        wrapOptions: { middleware },
                        meAsNotes: this.chat.type === ChatType.Saved
                    })
                    // generateTitleIcons(peerId)
                ]);
                if (!middleware()) {
                    return;
                }
            }
            return () => {
                replaceContent(this.title, titleEl);
                // if(icons) {
                //   this.title.append(...icons);
                // }
            };
        });
    }
    setTitle(count) {
        this.setTitleManual(count).then((setTitleCallback) => setTitleCallback());
    }
    messagesCounter({ middleware, key, minusFirst, displayLoading }) {
        const el = new I18n.IntlElement(displayLoading ? {
            key: 'Loading'
        } : {
            key,
            args: [1]
        });
        createRoot((dispose) => {
            middleware.onDestroy(dispose);
            createEffect(on(() => [this.chat.historyStorage.count, this.chat.historyStorage.wasFetched], ([count]) => {
                el.compareAndUpdate({ key, args: [count - (minusFirst ? 1 : 0)] });
            }, { defer: displayLoading ? !this.chat.historyStorage.wasFetched : true }));
        });
        return el;
    }
    createStatus() {
        if (!this.subtitle || (this.chat.type !== ChatType.Chat && this.chat.type !== ChatType.Saved))
            return;
        const middlewareHelper = getMiddleware();
        const middleware = middlewareHelper.get();
        const listenerSetter = new ListenerSetter();
        let prepare;
        if (this.chat.type === ChatType.Saved || this.peerId === rootScope.myId) {
            const el = this.messagesCounter({
                middleware,
                key: 'messages',
                displayLoading: this.peerId === rootScope.myId
            });
            prepare = () => __awaiter(this, void 0, void 0, function* () {
                const historyStorage = this.chat.getHistoryStorage();
                el.compareAndUpdate({ args: [historyStorage.count] });
                return () => replaceContent(this.subtitle, el.element);
            });
        }
        else if (this.chat.threadId) {
            prepare = () => __awaiter(this, void 0, void 0, function* () {
                const title = yield wrapPeerTitle({ peerId: this.peerId, dialog: true });
                const span = i18n('TopicProfileStatus', [title]);
                return () => replaceContent(this.subtitle, span);
            });
        }
        else if (this.chat.isMonoforum && this.chat.canManageDirectMessages && !this.chat.monoforumThreadId) {
            listenerSetter.add(rootScope)('monoforum_dialogs_update', ({ dialogs }) => {
                if (!dialogs.find(dialog => dialog.parentPeerId === this.chat.peerId))
                    return;
                setAuto();
            });
            listenerSetter.add(rootScope)('monoforum_dialogs_drop', () => {
                setAuto();
            });
            prepare = () => __awaiter(this, void 0, void 0, function* () {
                var _a;
                const ackedResult = yield this.managers.acknowledged.monoforumDialogsStorage.getDialogs({ parentPeerId: this.peerId, limit: 1 });
                const initialCount = ackedResult.cached ? (yield ackedResult.result).count || 0 : '~';
                const el = new I18n.IntlElement({
                    key: 'ChannelDirectMessages.ThreadsCount',
                    args: [initialCount]
                });
                if (!ackedResult.cached)
                    (_a = ackedResult.result) === null || _a === void 0 ? void 0 : _a.then(({ count }) => el.compareAndUpdate({
                        key: 'ChannelDirectMessages.ThreadsCount',
                        args: [count]
                    }));
                return () => replaceContent(this.subtitle, el.element);
            });
        }
        else if (this.chat.isMonoforum) {
            listenerSetter.add(rootScope)('history_multiappend', (message) => {
                if (message.peerId !== this.chat.peerId)
                    return;
                if (this.chat.monoforumThreadId && getPeerId(message === null || message === void 0 ? void 0 : message.saved_peer_id) !== this.chat.monoforumThreadId)
                    return;
                setAuto();
            });
            listenerSetter.add(rootScope)('history_delete', ({ peerId }) => {
                if (peerId !== this.chat.peerId)
                    return;
                setAuto();
            });
            prepare = () => __awaiter(this, void 0, void 0, function* () {
                var _a;
                const ackedResult = yield this.managers.acknowledged.appMessagesManager.getHistory(Object.assign(Object.assign({}, this.chat.requestHistoryOptionsPart), { fetchIfWasNotFetched: true, limit: 1 }));
                const initialCount = ackedResult.cached ? (yield ackedResult.result).count || 0 : '~';
                const el = new I18n.IntlElement({
                    key: 'ChannelDirectMessages.MessagesCount',
                    args: [initialCount]
                });
                if (!ackedResult.cached)
                    (_a = ackedResult.result) === null || _a === void 0 ? void 0 : _a.then(({ count }) => el.compareAndUpdate({
                        key: 'ChannelDirectMessages.MessagesCount',
                        args: [count]
                    }));
                return () => replaceContent(this.subtitle, el.element);
            });
        }
        else {
            const peerId = this.peerId;
            listenerSetter.add(rootScope)('peer_typings', ({ peerId: _peerId }) => {
                if (peerId === _peerId) {
                    setAuto();
                }
            });
            listenerSetter.add(rootScope)('user_update', (userId) => {
                if (peerId === userId.toPeerId()) {
                    setAuto();
                }
            });
            const interval = window.setInterval(() => setAuto(), 60e3);
            middleware.onDestroy(() => {
                clearInterval(interval);
            });
            prepare = (needClear) => {
                return this.chat.appImManager.setPeerStatus({
                    peerId,
                    element: this.subtitle,
                    needClear,
                    useWhitespace: false,
                    middleware
                });
            };
        }
        middleware.onDestroy(() => {
            listenerSetter.removeAll();
        });
        const setAuto = () => {
            prepare(false).then((callback) => middleware() && (callback === null || callback === void 0 ? void 0 : callback()));
        };
        return {
            prepare,
            destroy: () => middlewareHelper.destroy()
        };
    }
    createAutoDeleteSubmenu() {
        return __awaiter(this, void 0, void 0, function* () {
            const options = getDefaultOptions({
                offLabel: () => i18n('Never')
            });
            const menu = yield ButtonMenu({
                buttons: [
                    ...options.map((option) => ({
                        iconElement: option.value === 0 ? Icon('auto_delete_circle_off') : createAutoDeleteIcon(option.value),
                        regularText: option.label(),
                        onClick: () => {
                            this.managers.appPrivacyManager.setAutoDeletePeriodFor(this.peerId, option.value);
                        }
                    })),
                    {
                        icon: 'tools',
                        text: 'Other',
                        onClick: () => this.chat.openAutoDeleteMessagesCustomTimePopup()
                    }
                ]
            });
            return menu;
        });
    }
}
