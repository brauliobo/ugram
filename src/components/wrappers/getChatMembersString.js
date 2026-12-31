import callbackify from '@helpers/callbackify';
import numberThousandSplitter from '@helpers/number/numberThousandSplitter';
import getParticipantsCount from '@appManagers/utils/chats/getParticipantsCount';
import { i18n } from '@lib/langPack';
import apiManagerProxy from '@lib/apiManagerProxy';
import rootScope from '@lib/rootScope';
import backend from '@backend';
function _getChatMembersString(chat, chatFull) {
    var _a;
    let count;
    if (chatFull) {
        count = getParticipantsCount(chatFull);
    }
    else {
        count = chat.participants_count || ((_a = chat.participants) === null || _a === void 0 ? void 0 : _a.participants.length);
    }
    const isBroadcast = chat.pFlags.broadcast;
    count = count || 1;
    const key = isBroadcast ? 'Peer.Status.Subscribers' : 'Peer.Status.Member';
    return i18n(key, [numberThousandSplitter(count)]);
}
export default function getChatMembersString(chatId, managers, chat, onlySync, chatFull) {
    chat !== null && chat !== void 0 ? chat : (chat = apiManagerProxy.getChat(chatId));
    if (chat._ === 'chatForbidden') {
        return i18n('YouWereKicked');
    }
    if (onlySync) {
        return _getChatMembersString(chat, undefined);
    }
    const result = chatFull || backend.profile.getCachedFullChat(chatId);
    return callbackify(result, (chatFull) => _getChatMembersString(chat, chatFull));
}
