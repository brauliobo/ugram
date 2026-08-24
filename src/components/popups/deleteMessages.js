var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import rootScope from '@lib/rootScope';
import PopupElement, { addCancelButton } from '.';
import PopupPeer from '@components/popups/peer';
import { ChatType } from '@components/chat/chatType';
import { i18n } from '@lib/langPack';
import hasRights from '@appManagers/utils/chats/hasRights';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import { formatFullSentTime } from '@helpers/date';
import tsNow from '@helpers/tsNow';
import PopupDeleteMegagroupMessages from '@components/popups/deleteMegagroupMessages';
import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
import namedPromises from '@helpers/namedPromises';
import isEphemeralMessage from '@appManagers/utils/messages/isEphemeralMessage';
export default class PopupDeleteMessages {
    constructor(peerId, mids, type, onConfirm, threadId) {
        this.peerId = peerId;
        this.mids = mids;
        this.type = type;
        this.onConfirm = onConfirm;
        this.threadId = threadId;
        this.construct();
    }
    construct() {
        return __awaiter(this, void 0, void 0, function* () {
            let { peerId, mids, type, onConfirm, threadId } = this;
            mids = mids.slice();
            const managers = PopupElement.MANAGERS;
            const { peerTitleElement, isBot, messages } = yield namedPromises({
                peerTitleElement: wrapPeerTitle({ peerId, threadId, onlyFirstName: true }),
                isBot: managers.appPeersManager.isBot(peerId),
                // scheduled mids belong to a separate storage; getMessageByPeer would read history and
                // return undefined / another chat's message (breaking the megagroup-admin & giveaway checks)
                messages: Promise.all(mids.map((mid) => type === ChatType.Scheduled ?
                    managers.appMessagesManager.getScheduledMessageByPeer(peerId, mid) :
                    managers.appMessagesManager.getMessageByPeer(peerId, mid)))
            });
            const isEphemeral = !!messages.length && messages.every(isEphemeralMessage);
            const isMegagroup = yield managers.appPeersManager.isMegagroup(peerId);
            if (!isEphemeral && isMegagroup && !messages.some((message) => message.pFlags.out)) {
                const participants = yield managers.appProfileManager.getParticipants({
                    id: peerId.toChatId(),
                    filter: { _: 'channelParticipantsAdmins' },
                    limit: 100
                });
                const foundAdmin = messages.some((message) => {
                    return participants.participants.some((participant) => getParticipantPeerId(participant) === message.fromId);
                });
                if (!foundAdmin) {
                    PopupElement.createPopup(PopupDeleteMegagroupMessages, {
                        messages,
                        onConfirm: this.onConfirm
                    });
                    return;
                }
            }
            const callback = (e, checked, revoke) => {
                onConfirm === null || onConfirm === void 0 ? void 0 : onConfirm();
                if (type === ChatType.Scheduled) {
                    managers.appMessagesManager.deleteScheduledMessages(peerId, mids);
                }
                else {
                    const needRevoke = !!checked.size || revoke;
                    if (peerId.isUser() && needRevoke && canRevoke.length !== mids.length) {
                        managers.appMessagesManager.deleteMessages(peerId, canRevoke, true);
                        managers.appMessagesManager.deleteMessages(peerId, mids.filter((mid) => !canRevoke.includes(mid)), false);
                    }
                    else {
                        managers.appMessagesManager.deleteMessages(peerId, mids, needRevoke);
                    }
                }
            };
            const buttons = [{
                    langKey: 'Delete',
                    isDanger: true,
                    callback
                }];
            const checkboxes = [];
            let title, titleArgs, description, descriptionArgs;
            const isSingleMessage = mids.length === 1;
            if (isSingleMessage) {
                title = 'DeleteSingleMessagesTitle';
            }
            else {
                title = 'DeleteMessagesTitle';
                titleArgs = [i18n('messages', [mids.length])];
            }
            if (isEphemeral) {
                description = isSingleMessage ? 'AreYouSureDeleteSingleMessage' : 'AreYouSureDeleteFewMessages';
            }
            else if (isMegagroup) {
                description = isSingleMessage ? 'AreYouSureDeleteSingleMessageMega' : 'AreYouSureDeleteFewMessagesMega';
            }
            else if (isBot) {
                description = isSingleMessage ? 'AreYouSureDeleteSingleMessageBot' : 'AreYouSureDeleteFewMessagesBot';
            }
            else {
                description = isSingleMessage ? 'AreYouSureDeleteSingleMessage' : 'AreYouSureDeleteFewMessages';
            }
            let canRevoke = mids.slice();
            if (isEphemeral) {
                canRevoke = [];
            }
            else if (peerId === rootScope.myId || type === ChatType.Scheduled || isBot) {
            }
            else if (peerId.isUser()) {
                canRevoke = canRevoke.filter((mid, idx) => {
                    const message = messages[idx];
                    const media = message.media;
                    if ((media === null || media === void 0 ? void 0 : media._) === 'messageMediaDice') {
                        return false;
                    }
                    return true;
                });
                if (canRevoke.length === mids.length) {
                    checkboxes.push({
                        text: 'DeleteMessagesOptionAlso',
                        textArgs: [peerTitleElement]
                    });
                }
                else {
                    description = isSingleMessage ? 'AreYouSureDeleteSingleMessageOnlyMe' : 'AreYouSureDeleteFewMessagesOnlyMe';
                    if (canRevoke.length) {
                        checkboxes.push({
                            text: 'DeleteMessagesOption'
                        });
                        description = 'AreYouSureDeleteFewMessagesMixed';
                        descriptionArgs = [peerTitleElement];
                    }
                }
            }
            else {
                const chat = yield managers.appChatsManager.getChat(peerId.toChatId());
                const _hasRights = hasRights(chat, 'delete_messages');
                if (chat._ === 'chat') {
                    canRevoke = _hasRights ? canRevoke : canRevoke.filter((mid, idx) => {
                        const message = messages[idx];
                        return message.fromId === rootScope.myId;
                    });
                    if (canRevoke.length) {
                        if (canRevoke.length === mids.length) {
                            checkboxes.push({
                                text: 'DeleteForAll'
                            });
                        }
                        else {
                            checkboxes.push({
                                text: 'DeleteMessagesOption'
                            });
                            description = 'DeleteMessagesTextGroup';
                            descriptionArgs = [i18n('messages', [canRevoke.length])];
                        }
                    }
                }
                else {
                    let foundGiveaway;
                    messages.find((message) => {
                        var _a;
                        return message &&
                            ((_a = message.media) === null || _a === void 0 ? void 0 : _a._) === 'messageMediaGiveaway' &&
                            !message.fwdFromId &&
                            (foundGiveaway = message.media);
                    });
                    if (foundGiveaway && foundGiveaway.until_date >= tsNow(true)) {
                        title = 'BoostingGiveawayDeleteMsgTitle';
                        description = 'BoostingGiveawayDeleteMsgText';
                        descriptionArgs = [formatFullSentTime(foundGiveaway.until_date, undefined, true)];
                    }
                    buttons[0].callback = (e, checked) => callback(e, checked, true);
                }
            }
            addCancelButton(buttons);
            const popup = PopupElement.createPopup(PopupPeer, 'popup-delete-chat', {
                peerId,
                threadId,
                titleLangKey: title,
                titleLangArgs: titleArgs,
                descriptionLangKey: description,
                descriptionLangArgs: descriptionArgs,
                buttons,
                checkboxes
            });
            popup.show();
        });
    }
}
