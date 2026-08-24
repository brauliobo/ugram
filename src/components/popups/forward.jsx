var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import flatten from '@helpers/array/flatten';
import appImManager from '@lib/appImManager';
import rootScope from '@lib/rootScope';
import { toastNew } from '@components/toast';
import showPickUserPopup from '@components/popups/pickUser';
import getMediaFromMessage from '@appManagers/utils/messages/getMediaFromMessage';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import { copyTextToClipboard } from '@helpers/clipboard';
import { i18n, join } from '@lib/langPack';
import { useAppConfig, useIsFrozen } from '@stores/appState';
import { createMemo, createRoot, Show } from 'solid-js';
import { createStore } from 'solid-js/store';
import Animated from '@helpers/solid/animations';
import classNames from '@helpers/string/classNames';
import InputFieldMessage from '@components/inputFieldMessage';
import PopupElement from '@components/popups/indexTsx';
import ChatInput from '@components/chat/input';
import ListenerSetter from '@helpers/listenerSetter';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import SendMenu from '@components/chat/sendContextMenu';
import showScheduleSendingPopup from '@components/popups/scheduleSendingPopup';
import { getMiddleware } from '@helpers/middleware';
import { SEND_WHEN_ONLINE_TIMESTAMP } from '@appManagers/constants';
import { getForwardFooterMode, getForwardSelectionPeerIds } from '@components/popups/forwardShareSelection';
function resolveChatRightsActions(peerIdMids) {
    return __awaiter(this, void 0, void 0, function* () {
        const messagesPromises = Object.keys(peerIdMids).map((peerId) => {
            const mids = peerIdMids[peerId];
            return mids.map((mid) => {
                return rootScope.managers.appMessagesManager.getMessageByPeer(peerId.toPeerId(), mid);
            });
        });
        const messages = yield Promise.all(flatten(messagesPromises));
        const actions = new Set();
        messages.forEach((message) => {
            if (!message) {
                return;
            }
            const media = getMediaFromMessage(message);
            let action;
            if (!media) {
                if (message.viaBotId) {
                    action = 'send_inline';
                }
                else {
                    action = 'send_plain';
                }
            }
            else {
                if (media._ === 'webPage') {
                    action = 'embed_links';
                }
                else if (media._ === 'photo') {
                    action = 'send_photos';
                }
                else if (media._ === 'game') {
                    action = 'send_games';
                }
                else {
                    switch (media.type) {
                        case 'audio':
                            action = 'send_audios';
                            break;
                        case 'gif':
                            action = 'send_gifs';
                            break;
                        case 'round':
                            action = 'send_roundvideos';
                            break;
                        case 'sticker':
                            action = 'send_stickers';
                            break;
                        case 'voice':
                            action = 'send_voices';
                            break;
                        case 'video':
                            action = 'send_videos';
                            break;
                        default:
                            action = 'send_docs';
                            break;
                    }
                }
            }
            if (action) {
                actions.add(action);
            }
        });
        return Array.from(actions);
    });
}
export default function showForwardPopup(peerIdMids, _onSelect, noTopics, onClose) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        // Keep the positional argument for callers that pass an onClose callback.
        void noTopics;
        const chatRightsActions = peerIdMids ? yield resolveChatRightsActions(peerIdMids) : [];
        if (!chatRightsActions.length) {
            chatRightsActions.push('send_plain');
        }
        let canCopyLink = false, messageCount = 0;
        if (peerIdMids) {
            for (const fromPeerId in peerIdMids) {
                const mids = peerIdMids[fromPeerId];
                messageCount += mids.length;
            }
            const fromPeerIdStr = Object.keys(peerIdMids)[0];
            const fromPeerId = fromPeerIdStr.toPeerId();
            const mid = peerIdMids[fromPeerIdStr][0];
            const firstMessage = yield rootScope.managers.appMessagesManager.getMessageByPeer(fromPeerId, mid);
            canCopyLink = !!((_a = firstMessage === null || firstMessage === void 0 ? void 0 : firstMessage.pFlags) === null || _a === void 0 ? void 0 : _a.post);
        }
        const { message_length_max: MAX_MESSAGE_LENGTH } = yield rootScope.managers.apiManager.getConfig();
        const listenerSetter = new ListenerSetter();
        const sendMenuMiddleware = getMiddleware();
        let sendMenu;
        let sendMenuElement;
        let silent = false;
        let scheduleDate;
        let scheduleRepeatPeriod;
        // eslint-disable-next-line prefer-const -- referenced by starsState memo created before the popup handle is assigned
        let handle;
        let finalizingThroughButton = false;
        let starsStateDispose;
        const starsState = createRoot((dispose) => {
            starsStateDispose = dispose;
            const [store, set] = createStore({
                messageLength: 0,
                selectedPeers: [],
                starsTick: 0
            });
            const messageMsgCount = createMemo(() => {
                const len = store.messageLength;
                if (!len)
                    return 0;
                return Math.max(1, Math.ceil(len / MAX_MESSAGE_LENGTH));
            });
            const totalMessages = createMemo(() => messageCount + messageMsgCount());
            const totalStars = createMemo(() => {
                var _a;
                store.starsTick;
                const msgs = totalMessages();
                if (!msgs)
                    return 0;
                const map = (_a = handle === null || handle === void 0 ? void 0 : handle.selector) === null || _a === void 0 ? void 0 : _a.starsAmountByPeer;
                if (!map)
                    return 0;
                const peers = store.selectedPeers;
                if (!peers.length)
                    return 0;
                let sum = 0;
                for (const peerId of peers) {
                    sum += (map.get(peerId) || 0) * msgs;
                }
                return sum;
            });
            return { store, set, totalStars };
        });
        const handleCopyLink = () => __awaiter(this, void 0, void 0, function* () {
            const fromPeerIdStr = Object.keys(peerIdMids)[0];
            const fromPeerId = fromPeerIdStr.toPeerId();
            const mid = peerIdMids[fromPeerIdStr][0];
            const username = yield rootScope.managers.appPeersManager.getPeerUsername(fromPeerId);
            const msgId = getServerMessageId(mid);
            let url = 'https://t.me/';
            if (username) {
                url += username + '/' + msgId;
            }
            else {
                url += 'c/' + fromPeerId.toChatId() + '/' + msgId;
            }
            copyTextToClipboard(url);
            toastNew({ langPackKey: 'LinkCopied' });
            handle.hide();
        });
        const processSingle = (_a, openChat_1) => __awaiter(this, [_a, openChat_1], void 0, function* ({ peerId, threadId, monoforumThreadId }, openChat) {
            if (_onSelect) {
                const res = _onSelect(peerId, threadId);
                if (res instanceof Promise) {
                    yield res;
                }
            }
            let success;
            if (openChat) {
                yield appImManager.setInnerPeer({ peerId, threadId, monoforumThreadId });
                appImManager.chat.input.initMessagesForward(peerIdMids);
            }
            else {
                const result = yield ChatInput.sendMessageWithForward({
                    inputField,
                    sendingParams: {
                        peerId,
                        threadId,
                        silent: silent || undefined,
                        scheduleDate: scheduleDate || undefined,
                        scheduleRepeatPeriod: scheduleRepeatPeriod || undefined
                    },
                    forwarding: peerIdMids,
                    slowModeParams: {
                        peerId,
                        element: btnRef,
                        managers: rootScope.managers
                    }
                });
                success = !!result;
            }
            return success;
        });
        const updateSendMenuPeerParams = () => {
            var _a, _b, _c;
            if (!sendMenu)
                return;
            const peerIds = getForwardSelectionPeerIds((_a = handle === null || handle === void 0 ? void 0 : handle.getSelected()) !== null && _a !== void 0 ? _a : []);
            const allSelf = peerIds.length > 0 && peerIds.every((p) => p === rootScope.myId);
            const peerId = allSelf ?
                rootScope.myId :
                ((_b = peerIds.find((p) => p !== rootScope.myId)) !== null && _b !== void 0 ? _b : rootScope.myId);
            const map = (_c = handle === null || handle === void 0 ? void 0 : handle.selector) === null || _c === void 0 ? void 0 : _c.starsAmountByPeer;
            const isPaid = map ? peerIds.some((p) => (map.get(p) || 0) > 0) : false;
            sendMenu.setPeerParams({ peerId, isPaid });
        };
        const setupSendMenu = (btn) => {
            if (!btn)
                return;
            sendMenuElement === null || sendMenuElement === void 0 ? void 0 : sendMenuElement.remove();
            sendMenuElement = undefined;
            sendMenuMiddleware.clean();
            if (!popupContainerEl)
                return;
            sendMenu = new SendMenu({
                onSilentClick: () => {
                    silent = true;
                    finalizingThroughButton = true;
                    handle.finalize();
                },
                onScheduleClick: () => {
                    showScheduleSendingPopup({
                        onPick: (timestamp, repeatPeriod) => {
                            scheduleDate = timestamp;
                            scheduleRepeatPeriod = repeatPeriod;
                            finalizingThroughButton = true;
                            handle.finalize();
                        },
                        canSendWhenOnline: false
                    });
                },
                onSendWhenOnlineClick: () => {
                    scheduleDate = SEND_WHEN_ONLINE_TIMESTAMP;
                    finalizingThroughButton = true;
                    handle.finalize();
                },
                canSendWhenOnline: () => __awaiter(this, void 0, void 0, function* () {
                    var _a, _b, _c;
                    const peerIds = getForwardSelectionPeerIds((_a = handle === null || handle === void 0 ? void 0 : handle.getSelected()) !== null && _a !== void 0 ? _a : []);
                    if (peerIds.length !== 1)
                        return false;
                    const peerId = peerIds[0];
                    if (peerId === rootScope.myId || !peerId.isUser())
                        return false;
                    if (!(yield rootScope.managers.appUsersManager.isUserOnlineVisible(peerId.toUserId()))) {
                        return false;
                    }
                    const user = yield rootScope.managers.appUsersManager.getUser(peerId.toUserId());
                    if ((_b = user === null || user === void 0 ? void 0 : user.pFlags) === null || _b === void 0 ? void 0 : _b.bot)
                        return false;
                    return ((_c = user === null || user === void 0 ? void 0 : user.status) === null || _c === void 0 ? void 0 : _c._) !== 'userStatusOnline';
                }),
                middleware: sendMenuMiddleware.get(),
                openSide: 'top-left',
                onContextElement: btn,
                onOpen: () => {
                    var _a;
                    const peerIds = getForwardSelectionPeerIds((_a = handle === null || handle === void 0 ? void 0 : handle.getSelected()) !== null && _a !== void 0 ? _a : []);
                    return peerIds.length > 0;
                },
                onRef: (element) => {
                    sendMenuElement = element;
                    popupContainerEl.appendChild(element);
                }
            });
            updateSendMenuPeerParams();
        };
        const resetSendOptions = () => {
            silent = false;
            scheduleDate = undefined;
            scheduleRepeatPeriod = undefined;
        };
        let onSelect;
        if (!peerIdMids && _onSelect) {
            onSelect = (chosen) => _onSelect(chosen[0].peerId, chosen[0].threadId);
        }
        else {
            onSelect = (chosen) => __awaiter(this, void 0, void 0, function* () {
                const sentToPeerIds = new Set();
                const succeeded = [];
                const isSavedMessagesNoText = chosen.length === 1 &&
                    chosen[0].peerId === rootScope.myId &&
                    !starsState.store.messageLength;
                const openChat = chosen.length === 1 && !finalizingThroughButton && !isSavedMessagesNoText;
                for (const item of chosen) {
                    const success = yield processSingle(item, openChat);
                    if (success) {
                        sentToPeerIds.add(item.peerId);
                        succeeded.push(item);
                    }
                }
                if (sentToPeerIds.size === 1 && [...sentToPeerIds.values()][0] === rootScope.myId) {
                    toastNew({
                        langPackKey: messageCount > 1 ? 'FwdMessagesToSavedMessages' : 'FwdMessageToSavedMessages'
                    });
                }
                else if (sentToPeerIds.size) {
                    const peerTitles = sentToPeerIds.size <= 3 ? yield Promise.all(Array.from(sentToPeerIds).map((peerId) => {
                        return wrapPeerTitle({ peerId, dialog: true });
                    })) : [];
                    const boldPeerTitles = peerTitles.map((element) => {
                        const b = document.createElement('b');
                        b.append(element);
                        return b;
                    });
                    toastNew({
                        langPackKey: messageCount === 1 ? 'FwdMessageTo' : 'FwdMessagesTo',
                        langPackArguments: peerTitles.length ? [join(boldPeerTitles)] : [i18n('FwdMessagesToChats', [sentToPeerIds.size])]
                    });
                }
                // * deselect failed
                if (!openChat && succeeded.length !== chosen.length) {
                    handle.selector.removeBatch(succeeded.map(({ key }) => key));
                    throw new Error();
                }
            });
        }
        let btnRef, inputField, popupContainerEl;
        handle = showPickUserPopup(Object.assign(Object.assign({ peerType: ['dialogs', 'contacts'], containerProps: { ref: (el) => popupContainerEl = el }, onSelect, onChange: () => {
                const peerIds = getForwardSelectionPeerIds(handle.getSelected());
                starsState.set('selectedPeers', peerIds);
                updateSendMenuPeerParams();
            }, onSelectionChange: (selected) => {
                starsState.set('selectedPeers', getForwardSelectionPeerIds(selected));
                updateSendMenuPeerParams();
            }, multiSelect: 'enabled', placeholder: 'ShareModal.Search.ForwardPlaceholder', chatRightsActions, selfPresence: 'ChatYourSelf', useTopics: true, showSelectedChips: false, titleLangKey: 'ShareTo', showTopPeers: IS_TOUCH_SUPPORTED, recipientGrid: !IS_TOUCH_SUPPORTED }, (useIsFrozen() && {
            getMoreCustom: () => __awaiter(this, void 0, void 0, function* () {
                const appConfig = useAppConfig();
                const peer = yield rootScope.managers.appUsersManager.resolveUsername(appConfig.freeze_appeal_url.split('/').pop());
                return {
                    result: [peer.id.toPeerId(peer._ !== 'user')],
                    isEnd: true
                };
            }),
            peerType: ['custom'],
            noSearch: true,
            headerLangPackKey: 'Forward'
        })), { footer: () => {
                const hasMessage = () => !!starsState.store.messageLength;
                const hasSelection = () => !!starsState.store.selectedPeers.length;
                const footerMode = () => getForwardFooterMode({
                    canCopyLink,
                    hasSelection: hasSelection(),
                    hasMessage: hasMessage()
                });
                const showCopyLink = () => footerMode() === 'copy-link';
                const isFooterHidden = () => footerMode() === 'hidden';
                return (<div class={classNames('popup-forward-footer-content', isFooterHidden() && 'is-hidden')}>
          <Animated type="cross-fade" itemClass="popup-forward-footer-item">
            <Show when={showCopyLink()} fallback={<InputFieldMessage btnProps={{
                            ref: (ref) => {
                                btnRef = ref;
                                setupSendMenu(ref);
                            },
                            onClick: () => {
                                resetSendOptions();
                                finalizingThroughButton = true;
                                handle.finalize();
                            }
                        }} ref={(ref) => inputField = ref} listenerSetter={listenerSetter} onInput={(_hasValue, length) => starsState.set('messageLength', length)} stars={starsState.totalStars}/>}>
              <PopupElement.FooterButton callback={handleCopyLink}>
                {i18n('CopyShareLink')}
              </PopupElement.FooterButton>
            </Show>
          </Animated>
        </div>);
            }, onClose: () => {
                listenerSetter.removeAll();
                sendMenuElement === null || sendMenuElement === void 0 ? void 0 : sendMenuElement.remove();
                sendMenuMiddleware.destroy();
                starsStateDispose === null || starsStateDispose === void 0 ? void 0 : starsStateDispose();
                handle.selector && (handle.selector.onStarsAmountUpdate = undefined);
                onClose === null || onClose === void 0 ? void 0 : onClose();
            }, btnConfirmOnEnter: () => btnRef }));
        if (handle.selector) {
            handle.selector.onStarsAmountUpdate = () => {
                starsState.set('starsTick', (t) => t + 1);
            };
        }
    });
}
