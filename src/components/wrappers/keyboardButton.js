var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { copyTextToClipboard } from '@helpers/clipboard';
import cancelEvent from '@helpers/dom/cancelEvent';
import findUpClassName from '@helpers/dom/findUpClassName';
import htmlToDocumentFragment from '@helpers/dom/htmlToDocumentFragment';
import toggleDisability from '@helpers/dom/toggleDisability';
import { i18n } from '@lib/langPack';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import rootScope from '@lib/rootScope';
import { showPickUser3Popup } from '@components/popups/pickUser';
import selectRequestPeers from '@components/popups/requestPeer';
import { toast, toastNew } from '@components/toast';
import wrapCustomEmoji from '@components/wrappers/customEmoji';
import { makeMediaSize } from '@helpers/mediaSize';
import ReplyMarkupLayout from '@components/chat/bubbleParts/replyMarkupLayout';
import classNames from '@helpers/string/classNames';
import showCreateBotPopup from '@components/popups/createBot';
import confirmationPopup from '@components/confirmationPopup';
import SolidJSHotReloadGuardProvider from '@lib/solidjs/hotReloadGuardProvider';
import { wrapFormattedDuration } from './wrapDuration';
import formatDuration from '@helpers/formatDuration';
export function getKeyboardButtonHandler({ button, chat, message, replyMarkup, wrapOptions, className }) {
    var _a;
    let text = wrapRichText(button.text, { noLinks: true, noLinebreaks: true });
    let buttonEl;
    let icon;
    let onClick;
    let as = 'button';
    const refCallbacks = [(ref) => {
            buttonEl = ref;
        }];
    const classNamesArr = [className].filter(Boolean);
    const { peerId } = chat;
    const messageMedia = message === null || message === void 0 ? void 0 : message.media;
    const messageMid = (replyMarkup === null || replyMarkup === void 0 ? void 0 : replyMarkup.mid) || (message === null || message === void 0 ? void 0 : message.mid);
    const botId = (replyMarkup === null || replyMarkup === void 0 ? void 0 : replyMarkup.fromId) || (message === null || message === void 0 ? void 0 : message.viaBotId) || (message === null || message === void 0 ? void 0 : message.fromId);
    switch (button._) {
        case 'keyboardButtonUrl': {
            const r = wrapRichText(' ', {
                entities: [{
                        _: 'messageEntityTextUrl',
                        length: 1,
                        offset: 0,
                        url: button.url
                    }]
            });
            const anchor = htmlToDocumentFragment(r).firstElementChild;
            as = 'a';
            classNamesArr.push('is-link', anchor.className);
            icon = 'arrow_next';
            refCallbacks.push((ref) => {
                anchor.getAttributeNames().forEach((name) => {
                    if (name !== 'class') {
                        ref.setAttribute(name, anchor.getAttribute(name));
                    }
                });
            });
            break;
        }
        case 'keyboardButtonSwitchInline': {
            classNamesArr.push('is-switch-inline');
            icon = 'forward_filled';
            onClick = (e) => {
                cancelEvent(e);
                let promise;
                if (button.pFlags.same_peer)
                    promise = Promise.resolve(peerId);
                else
                    promise = rootScope.managers.appInlineBotsManager.checkSwitchReturn(botId).then((peerId) => {
                        if (peerId) {
                            return peerId;
                        }
                        let types;
                        if (button.peer_types) {
                            const map = {
                                inlineQueryPeerTypePM: 'users',
                                inlineQueryPeerTypeBotPM: 'bots',
                                inlineQueryPeerTypeBroadcast: 'channels',
                                inlineQueryPeerTypeChat: 'groups',
                                inlineQueryPeerTypeMegagroup: 'groups'
                            };
                            types = button.peer_types.map((type) => map[type._]);
                        }
                        return showPickUser3Popup(types, ['send_inline']);
                    });
                promise.then((chosenPeerId) => __awaiter(this, void 0, void 0, function* () {
                    const threadId = peerId === chosenPeerId ? chat.threadId : undefined;
                    yield chat.appImManager.setInnerPeer({ peerId: chosenPeerId, threadId });
                    rootScope.managers.appInlineBotsManager.switchInlineQuery(chosenPeerId, threadId, botId, button.query);
                }));
            };
            break;
        }
        case 'keyboardButtonBuy': {
            const mediaInvoice = messageMedia._ === 'messageMediaInvoice' ? messageMedia : undefined;
            if (mediaInvoice === null || mediaInvoice === void 0 ? void 0 : mediaInvoice.extended_media) {
                return;
            }
            classNamesArr.push('is-buy');
            icon = 'card';
            if (mediaInvoice === null || mediaInvoice === void 0 ? void 0 : mediaInvoice.receipt_msg_id) {
                text = i18n('Message.ReplyActionButtonShowReceipt');
                classNamesArr.push('is-receipt');
            }
            break;
        }
        case 'keyboardButtonUrlAuth': {
            classNamesArr.push('is-url-auth');
            const { url, button_id } = button;
            onClick = () => {
                const toggle = toggleDisability([buttonEl], true);
                chat.appImManager.handleUrlAuth({
                    peerId,
                    mid: messageMid,
                    url,
                    buttonId: button_id
                }).then(() => {
                    toggle();
                });
            };
            break;
        }
        case 'keyboardButtonSimpleWebView':
        case 'keyboardButtonWebView': {
            classNamesArr.push('is-web-view');
            icon = 'webview';
            onClick = () => {
                const toggle = toggleDisability([buttonEl], true);
                chat.openWebApp({
                    botId,
                    url: button.url,
                    isSimpleWebView: button._ === 'keyboardButtonSimpleWebView',
                    buttonText: button.text
                }).finally(() => {
                    toggle();
                });
            };
            break;
        }
        case 'keyboardButtonRequestPhone': {
            classNamesArr.push('is-request-phone');
            onClick = () => {
                chat.appImManager.requestPhone(peerId);
            };
            break;
        }
        case 'keyboardButtonCallback': {
            onClick = () => {
                rootScope.managers.appInlineBotsManager.callbackButtonClick(peerId, messageMid, button)
                    .then((callbackAnswer) => {
                    if (typeof callbackAnswer.message === 'string' && callbackAnswer.message.length) {
                        if (callbackAnswer.pFlags.alert) {
                            confirmationPopup({
                                description: wrapRichText(callbackAnswer.message, { noLinks: true }),
                                button: { langKey: 'OK', isCancel: true }
                            }).catch(() => { });
                        }
                        else {
                            toast(wrapRichText(callbackAnswer.message, { noLinks: true, noLinebreaks: true }));
                        }
                    }
                    else if (typeof callbackAnswer.url === 'string' && callbackAnswer.url.length) {
                        chat.appImManager.openUrl(callbackAnswer.url, true);
                    }
                });
            };
            break;
        }
        case 'keyboardButtonGame': {
            classNamesArr.push('is-game');
            icon = 'play';
            onClick = () => {
                if (!message)
                    return;
                // Inline-sent game messages are not re-rendered after the server confirms.
                // The bubble's data-mid is patched in place — re-read it so we use the
                // server mid instead of the captured temp one.
                const bubble = findUpClassName(buttonEl, 'bubble');
                const currentMid = bubble && +bubble.dataset.mid;
                const target = (currentMid && currentMid !== message.mid ?
                    chat.getMessageByPeer(message.peerId, currentMid) :
                    undefined) || message;
                chat.appImManager.playGame(target);
            };
            break;
        }
        case 'keyboardButtonRequestPeer': {
            onClick = () => __awaiter(this, void 0, void 0, function* () {
                const peerType = button.peer_type;
                if (peerType._ === 'requestPeerTypeCreateBot') {
                    showCreateBotPopup({
                        requestingPeerId: peerId,
                        suggestedBotName: peerType.suggested_name,
                        suggestedUsername: peerType.suggested_username,
                        onCreate: (_a) => __awaiter(this, [_a], void 0, function* ({ name, username }) {
                            try {
                                const createBotResult = yield rootScope.managers.appBotsManager.createManagedBot({
                                    managerId: peerId,
                                    botName: name,
                                    username: username
                                });
                                if (createBotResult.status === 'wait') {
                                    toastNew({
                                        langPackKey: 'CreateBot.TooManyBotsCreated',
                                        langPackArguments: [wrapFormattedDuration(formatDuration(createBotResult.waitTime))]
                                    });
                                    return true; // Close it, wait time is long
                                }
                                if (createBotResult.status === 'error') {
                                    toastNew({
                                        langPackKey: 'CreateBot.FailedToCreate',
                                        langPackArguments: []
                                    });
                                    return false;
                                }
                                const user = createBotResult.user;
                                yield rootScope.managers.appMessagesManager.sendBotRequestedPeer(peerId, button.button_id, [user.id.toPeerId()], { mid: messageMid });
                                return true;
                            }
                            catch (_b) {
                                return false;
                            }
                        }),
                        HotReloadGuard: SolidJSHotReloadGuardProvider
                    });
                    return;
                }
                let requestedPeerIds;
                try {
                    requestedPeerIds = yield selectRequestPeers({ button, requestingPeerId: peerId });
                }
                catch (_a) {
                    return;
                }
                rootScope.managers.appMessagesManager.sendBotRequestedPeer(peerId, button.button_id, requestedPeerIds, { mid: messageMid }).catch((err) => {
                    if (err.type === 'CHAT_ADMIN_INVITE_REQUIRED') {
                        toastNew({
                            langPackKey: peerType._ === 'requestPeerTypeBroadcast' ? 'Error.RequestPeer.NoRights.Channel' : 'Error.RequestPeer.NoRights.Group'
                        });
                    }
                });
            });
            break;
        }
        case 'keyboardButtonCopy': {
            icon = 'copy';
            onClick = () => {
                copyTextToClipboard(button.copy_text);
                toastNew({ langPackKey: 'TextCopied' });
            };
            break;
        }
        default: {
            if (!message) {
                onClick = () => {
                    var _a;
                    rootScope.managers.appMessagesManager.sendText(Object.assign(Object.assign({}, (_a = chat.input) === null || _a === void 0 ? void 0 : _a.getEphemeralSendingSnapshot()), { peerId, text: button.text }));
                };
            }
            break;
        }
    }
    let bg;
    if (button.style) {
        if (button.style.pFlags.bg_success)
            bg = 'success';
        else if (button.style.pFlags.bg_danger)
            bg = 'danger';
        else if (button.style.pFlags.bg_primary)
            bg = 'primary';
        if (bg) {
            classNamesArr.push('reply-markup-button-bg', `reply-markup-button-bg-${bg}`);
        }
    }
    if ((_a = button.style) === null || _a === void 0 ? void 0 : _a.icon) {
        let customEmojiSize = wrapOptions === null || wrapOptions === void 0 ? void 0 : wrapOptions.customEmojiSize;
        if (customEmojiSize) {
            customEmojiSize = makeMediaSize(customEmojiSize.width - 2, customEmojiSize.height - 2);
        }
        text.prepend(wrapCustomEmoji(Object.assign(Object.assign({ docIds: [button.style.icon] }, wrapOptions), { textColor: bg ? 'white' : wrapOptions.textColor, customEmojiSize })), ' ');
    }
    return {
        text,
        onClick,
        icon,
        as,
        classNames: classNamesArr,
        refCallbacks,
        bg
    };
}
export default function wrapKeyboardButton(options) {
    const handler = getKeyboardButtonHandler(options);
    if (!handler)
        return;
    const { onClick: _onClick } = options;
    return ReplyMarkupLayout.Button({
        children: handler.text,
        class: classNames(...handler.classNames),
        onClick: _onClick ? (e) => (_onClick(), handler.onClick(e)) : handler.onClick,
        icon: handler.icon,
        ref: (ref) => {
            handler.refCallbacks.forEach((cb) => cb(ref));
        },
        as: handler.as
    });
}
