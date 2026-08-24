var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import _limitSymbols from '@helpers/string/limitSymbols';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import I18n from '@lib/langPack';
import apiManagerProxy from '@lib/apiManagerProxy';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import rootScope from '@lib/rootScope';
function getTitleIfMonoforum(chat, managers) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        if ((chat === null || chat === void 0 ? void 0 : chat._) !== 'channel' || !((_a = chat === null || chat === void 0 ? void 0 : chat.pFlags) === null || _a === void 0 ? void 0 : _a.monoforum) || !chat.linked_monoforum_id)
            return;
        const peerId = chat.linked_monoforum_id.toPeerId();
        const linkedChannel = (managers ? yield managers.appChatsManager.getChat(peerId.toChatId()) : apiManagerProxy.getChat(peerId.toChatId()));
        return linkedChannel === null || linkedChannel === void 0 ? void 0 : linkedChannel.title;
    });
}
export default function getPeerTitle(options) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const { peerId = rootScope.myId, plainText, onlyFirstName, username, limitSymbols, managers = rootScope.managers, useManagers, threadId } = options;
        let title = '';
        if (peerId.isUser()) {
            const user = useManagers ? yield managers.appUsersManager.getUser(peerId.toUserId()) : apiManagerProxy.getUser(peerId.toUserId());
            if (user) {
                if (((_a = user.pFlags) === null || _a === void 0 ? void 0 : _a.bot_forum_view) && threadId) {
                    const topic = yield managers.dialogsStorage.getForumTopic(peerId, threadId);
                    title = (topic === null || topic === void 0 ? void 0 : topic.title) || '';
                }
                else if (username) {
                    const username = getPeerActiveUsernames(user)[0] || '';
                    if (username)
                        title = '@' + username;
                }
                else {
                    if (user.first_name)
                        title += user.first_name;
                    if (user.last_name && (!onlyFirstName || !title))
                        title += ' ' + user.last_name;
                }
            }
            if (!title)
                title = !user || user.pFlags.deleted ? I18n.format(onlyFirstName ? 'Deleted' : 'HiddenName', true) : getPeerActiveUsernames(user)[0] || '';
            else
                title = title.trim();
        }
        else {
            if (threadId) {
                const topic = yield managers.dialogsStorage.getForumTopic(peerId, threadId);
                title = (topic === null || topic === void 0 ? void 0 : topic.title) || '';
            }
            if (!title) {
                const chat = (useManagers ? yield managers.appChatsManager.getChat(peerId.toChatId()) : apiManagerProxy.getChat(peerId.toChatId()));
                if (username) {
                    const username = getPeerActiveUsernames(chat)[0] || '';
                    if (username)
                        title = '@' + username;
                }
                else {
                    const monoforumTitle = !plainText ? yield getTitleIfMonoforum(chat, useManagers ? managers : undefined) : undefined;
                    title = monoforumTitle || (chat === null || chat === void 0 ? void 0 : chat.title) || '';
                }
            }
            if (onlyFirstName) {
                title = title.split(' ')[0];
            }
        }
        if (limitSymbols !== undefined) {
            title = _limitSymbols(title, limitSymbols, limitSymbols);
        }
        return plainText ? title : wrapEmojiText(title);
    });
}
