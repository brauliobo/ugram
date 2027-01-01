
import PopupElement, { addCancelButton } from '.';
import PopupPeer from '@components/popups/peer';
import { ChatType } from '@components/chat/chatType';
import { i18n } from '@lib/langPack';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import { formatFullSentTime } from '@helpers/date';
import tsNow from '@helpers/tsNow';
import PopupDeleteMegagroupMessages from '@components/popups/deleteMegagroupMessages';
import namedPromises from '@helpers/namedPromises';
import {toastNew} from '@components/toast';
import backend from '@backend';
import { ChatRight, MediaKind, ParticipantsFilterKind } from '@backend/model';
export default class PopupDeleteMessages {
    constructor(peerId, mids, type, onConfirm, threadId) {
        this.peerId = peerId;
        this.mids = mids;
        this.type = type;
        this.onConfirm = onConfirm;
        this.threadId = threadId;
        this.construct();
    }
    async construct() {
            let { peerId, mids, type, onConfirm, threadId } = this;
            mids = mids.slice();
            const { peerTitleElement, peer, messages } = await namedPromises({
                peerTitleElement: wrapPeerTitle({ peerId, threadId, onlyFirstName: true }),
                peer: backend.peers.get(peerId),
                // scheduled mids belong to a separate storage; getMessageByPeer would read history and
                // return undefined / another chat's message (breaking the megagroup-admin & giveaway checks)
                messages: Promise.all(mids.map((mid) => type === ChatType.Scheduled ?
                    backend.messages.getScheduledMessageByPeer(peerId, mid) :
                    backend.messages.getMessageByPeer(peerId, mid)))
            });
            const isBot = backend.model.peer.isBot(peer);
            const isEphemeral = !!messages.length && messages.every((message) => backend.model.message.isEphemeral(message));
            const isMegagroup = backend.model.peer.isMegagroup(peer);
            if(backend.supports('chats.admin') && backend.supports('chats.groups') && !isEphemeral && isMegagroup && !messages.some((message) => backend.model.message.isOut(message))) {
                const participants = await backend.profile.getParticipants({
                    id: peerId.toChatId(),
                    filter: backend.model.input.participantsFilter(ParticipantsFilterKind.ADMINS),
                    limit: 100
                });
                const foundAdmin = messages.some((message) => {
                    return participants.participants.some((participant) => backend.model.participant.peerId(participant) === message.fromId);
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
                    backend.messages.deleteScheduled(peerId, mids);
                }
                else {
                    const needRevoke = !!checked.size || revoke;
                    const remove = (messageIds, forEveryone) => backend.messages.delete({peerId, messageIds, forEveryone});
                    const deletion = peerId.isUser() && needRevoke && canRevoke.length !== mids.length ?
                        Promise.all([
                            remove(canRevoke, true),
                            remove(mids.filter((mid) => !canRevoke.includes(mid)), false)
                        ]) :
                        remove(mids, needRevoke);
                    deletion.catch((error) => {
                        if(error.type !== 'MESSAGE_DELETE_FORBIDDEN') throw error;
                        toastNew({langPackKey: 'Error.AnError'});
                    });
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
            else if (peerId === backend.session.peekMyId() || type === ChatType.Scheduled || isBot) {
            }
            else if (peerId.isUser()) {
                canRevoke = canRevoke.filter((mid, idx) => {
                    const message = messages[idx];
                    const media = message.media;
                    if (backend.model.media.kind(media) === MediaKind.DICE) {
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
                const chat = await backend.chats.getChat(peerId.toChatId());
                const _hasRights = backend.model.peer.hasRights(chat, ChatRight.DELETE_MESSAGES);
                if (backend.model.peer.isChat(chat) && !backend.model.peer.isForbidden(chat)) {
                    canRevoke = _hasRights ? canRevoke : canRevoke.filter((mid, idx) => {
                        const message = messages[idx];
                        return message.fromId === backend.session.peekMyId();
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
                        return message &&
                            backend.model.media.kind(message.media) === MediaKind.GIVEAWAY &&
                            !message.fwdFromId &&
                            (foundGiveaway = message.media);
                    });
                    const untilDate = backend.model.media.giveawayDetails(foundGiveaway)?.untilDate;
                    if (untilDate >= tsNow(true)) {
                        title = 'BoostingGiveawayDeleteMsgTitle';
                        description = 'BoostingGiveawayDeleteMsgText';
                        descriptionArgs = [formatFullSentTime(untilDate, undefined, true)];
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
        
    }
}
