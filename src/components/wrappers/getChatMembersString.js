import callbackify from '@helpers/callbackify';
import numberThousandSplitter from '@helpers/number/numberThousandSplitter';
import { i18n } from '@lib/langPack';
import rootScope from '@lib/rootScope';
import backend from '@backend';
function _getChatMembersString(chat, chatFull) {
    var _a;
    let count;
    if (chatFull) {
        count = backend.model.peer.participantsCount(chatFull);
    }
    else {
        count = backend.model.peer.reportedParticipantsCount(chat) || ((_a = chat.participants) === null || _a === void 0 ? void 0 : _a.participants.length);
    }
    const isBroadcast = backend.model.peer.isBroadcast(chat);
    count = count || 1;
    const key = isBroadcast ? 'Peer.Status.Subscribers' : 'Peer.Status.Member';
    return i18n(key, [numberThousandSplitter(count)]);
}
export default function getChatMembersString(chatId, chat, onlySync, chatFull) {
    chat !== null && chat !== void 0 ? chat : (chat = backend.peers.peek(chatId.toPeerId(true)));
    if (backend.model.peer.isChat(chat) && backend.model.peer.isForbidden(chat)) {
        return i18n('YouWereKicked');
    }
    if (onlySync) {
        return _getChatMembersString(chat, undefined);
    }
    const result = chatFull || backend.profile.peekFull(chatId.toPeerId(true));
    return callbackify(result, (chatFull) => _getChatMembersString(chat, chatFull));
}
