import { copyTextToClipboard } from '@helpers/clipboard';
import cancelEvent from '@helpers/dom/cancelEvent';
import findUpClassName from '@helpers/dom/findUpClassName';
import htmlToDocumentFragment from '@helpers/dom/htmlToDocumentFragment';
import toggleDisability from '@helpers/dom/toggleDisability';
import { i18n } from '@lib/langPack';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import { showPickUser3Popup } from '@components/popups/pickUser';
import selectRequestPeers from '@components/popups/requestPeer';
import { toast, toastNew } from '@components/toast';
import wrapCustomEmoji from '@components/wrappers/customEmoji';
import { makeMediaSize } from '@helpers/mediaSize';
import ReplyMarkupLayout from '@components/chat/bubbleParts/replyMarkupLayout';
import classNames from '@helpers/string/classNames';
import showCreateBotPopup from '@components/popups/createBot';
import confirmationPopup from '@components/confirmationPopup';
import { wrapFormattedDuration } from './wrapDuration';
import formatDuration from '@helpers/formatDuration';
import backend from '@backend';
import {BackendErrorKind, ChatRight, EntityKind, InlineQueryPeerKind, KeyboardButtonKind, MediaKind, RequestPeerKind} from '@backend/model';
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
    const messageMid = (replyMarkup === null || replyMarkup === void 0 ? void 0 : replyMarkup.mid) || (message === null || message === void 0 ? void 0 : backend.model.message.id(message));
    const botId = (replyMarkup === null || replyMarkup === void 0 ? void 0 : replyMarkup.fromId) || (message === null || message === void 0 ? void 0 : message.viaBotId) || (message === null || message === void 0 ? void 0 : backend.model.message.senderPeerId(message));
    const buttonKind = backend.model.keyboard.buttonKind(button);
    switch (buttonKind) {
        case KeyboardButtonKind.URL: {
            const r = wrapRichText(' ', {
                entities: [backend.model.entity.create(EntityKind.TEXT_URL, {
                        length: 1,
                        offset: 0,
                        url: button.url
                    })]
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
        case KeyboardButtonKind.SWITCH_INLINE: {
            classNamesArr.push('is-switch-inline');
            icon = 'forward_filled';
            onClick = (e) => {
                cancelEvent(e);
                let promise;
                if (backend.model.keyboard.isButtonSamePeer(button))
                    promise = Promise.resolve(peerId);
                else
                    promise = backend.bots.checkSwitchReturn(botId).then((peerId) => {
                        if (peerId) {
                            return peerId;
                        }
                        let types;
                        const {peerTypes} = backend.model.keyboard.buttonDetails(button);
                        if (peerTypes) {
                            const map = {
                                [InlineQueryPeerKind.PM]: 'users',
                                [InlineQueryPeerKind.BOT_PM]: 'bots',
                                [InlineQueryPeerKind.BROADCAST]: 'channels',
                                [InlineQueryPeerKind.CHAT]: 'groups',
                                [InlineQueryPeerKind.MEGAGROUP]: 'groups'
                            };
                            const kbModel = backend.model.keyboard;
                            types = peerTypes.map((type) => map[kbModel.inlineQueryPeerKind(type)]);
                        }
                        return showPickUser3Popup(types, [ChatRight.SEND_INLINE]);
                    });
                promise.then(async(chosenPeerId) => {
                    const threadId = peerId === chosenPeerId ? chat.threadId : undefined;
                    await chat.appImManager.setInnerPeer({ peerId: chosenPeerId, threadId });
                    backend.bots.switchInlineQuery({peerId: chosenPeerId, threadId, botId, query: button.query});
                });
            };
            break;
        }
        case KeyboardButtonKind.BUY: {
            const mediaInvoice = backend.model.media.kind(messageMedia) === MediaKind.INVOICE ? messageMedia : undefined;
            if (backend.model.media.extendedMedia(mediaInvoice)) {
                return;
            }
            classNamesArr.push('is-buy');
            icon = 'card';
            if (backend.model.media.receiptMessageId(mediaInvoice)) {
                text = i18n('Message.ReplyActionButtonShowReceipt');
                classNamesArr.push('is-receipt');
            }
            break;
        }
        case KeyboardButtonKind.URL_AUTH: {
            classNamesArr.push('is-url-auth');
            const {url} = button;
            const {buttonId} = backend.model.keyboard.buttonDetails(button);
            onClick = () => {
                const toggle = toggleDisability([buttonEl], true);
                chat.appImManager.handleUrlAuth({
                    peerId,
                    mid: messageMid,
                    url,
                    buttonId
                }).then(() => {
                    toggle();
                });
            };
            break;
        }
        case KeyboardButtonKind.SIMPLE_WEB_VIEW:
        case KeyboardButtonKind.WEB_VIEW: {
            classNamesArr.push('is-web-view');
            icon = 'webview';
            onClick = () => {
                const toggle = toggleDisability([buttonEl], true);
                chat.openWebApp({
                    botId,
                    url: button.url,
                    isSimpleWebView: buttonKind === KeyboardButtonKind.SIMPLE_WEB_VIEW,
                    buttonText: button.text
                }).finally(() => {
                    toggle();
                });
            };
            break;
        }
        case KeyboardButtonKind.REQUEST_PHONE: {
            classNamesArr.push('is-request-phone');
            onClick = () => {
                chat.appImManager.requestPhone(peerId);
            };
            break;
        }
        case KeyboardButtonKind.CALLBACK: {
            onClick = () => {
                backend.bots.callbackButtonClick({peerId, mid: messageMid, button})
                    .then((callbackAnswer) => {
                    if (typeof callbackAnswer.message === 'string' && callbackAnswer.message.length) {
                        if (backend.model.keyboard.isCallbackAlert(callbackAnswer)) {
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
        case KeyboardButtonKind.GAME: {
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
                const target = (currentMid && currentMid !== backend.model.message.id(message) ?
                    chat.getMessageByPeer(message.peerId, currentMid) :
                    undefined) || message;
                chat.appImManager.playGame(target);
            };
            break;
        }
        case KeyboardButtonKind.REQUEST_PEER: {
            onClick = async() => {
                const {buttonId, peerType} = backend.model.keyboard.buttonDetails(button);
                const peerTypeKind = backend.model.keyboard.requestPeerKind(peerType);
                if (peerTypeKind === RequestPeerKind.CREATE_BOT) {
                    const rules = backend.model.keyboard.requestPeerRules(peerType);
                    showCreateBotPopup({
                        requestingPeerId: peerId,
                        suggestedBotName: rules.suggestedName,
                        suggestedUsername: rules.suggestedUsername,
                        onCreate: async({ name, username }) => {
                            try {
                                const createBotResult = await backend.bots.createManagedBot({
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
                                await backend.bots.sendRequestedPeer({peerId, buttonId, requestedPeerIds: [user.id.toPeerId()], source: { mid: messageMid }});
                                return true;
                            }
                            catch (_b) {
                                return false;
                            }
                        }
                    });
                    return;
                }
                let requestedPeerIds;
                try {
                    requestedPeerIds = await selectRequestPeers({ button, requestingPeerId: peerId });
                }
                catch (_a) {
                    return;
                }
                backend.bots.sendRequestedPeer({peerId, buttonId, requestedPeerIds, source: { mid: messageMid }}).catch((err) => {
                    if (backend.model.error.kind(err) === BackendErrorKind.INVITE_PERMISSION_REQUIRED) {
                        toastNew({
                            langPackKey: peerTypeKind === RequestPeerKind.BROADCAST ? 'Error.RequestPeer.NoRights.Channel' : 'Error.RequestPeer.NoRights.Group'
                        });
                    }
                });
            };
            break;
        }
        case KeyboardButtonKind.COPY: {
            icon = 'copy';
            onClick = () => {
                copyTextToClipboard(backend.model.keyboard.buttonDetails(button).copyText);
                toastNew({ langPackKey: 'TextCopied' });
            };
            break;
        }
        default: {
            if (!message) {
                onClick = () => {
                    var _a;
                    backend.messages.sendText(Object.assign(Object.assign({}, (_a = chat.input) === null || _a === void 0 ? void 0 : _a.getEphemeralSendingSnapshot()), { peerId, text: button.text }));
                };
            }
            break;
        }
    }
    let bg;
    if (button.style) {
        if (backend.model.keyboard.isButtonSuccess(button))
            bg = 'success';
        else if (backend.model.keyboard.isButtonDanger(button))
            bg = 'danger';
        else if (backend.model.keyboard.isButtonPrimary(button))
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
