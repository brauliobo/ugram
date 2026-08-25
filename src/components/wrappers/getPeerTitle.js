import _limitSymbols from '@helpers/string/limitSymbols';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import I18n from '@lib/langPack';
import apiManagerProxy from '@lib/apiManagerProxy';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import rootScope from '@lib/rootScope';
async function getTitleIfMonoforum(chat, managers) {
        var _a;
        if ((chat === null || chat === void 0 ? void 0 : chat._) !== 'channel' || !((_a = chat === null || chat === void 0 ? void 0 : chat.pFlags) === null || _a === void 0 ? void 0 : _a.monoforum) || !chat.linked_monoforum_id)
            return;
        const peerId = chat.linked_monoforum_id.toPeerId();
        const linkedChannel = (managers ? await managers.appChatsManager.getChat(peerId.toChatId()) : apiManagerProxy.getChat(peerId.toChatId()));
        return linkedChannel === null || linkedChannel === void 0 ? void 0 : linkedChannel.title;
    }
export default async function getPeerTitle(options) {
        var _a;
        const { peerId = rootScope.myId, plainText, onlyFirstName, username, limitSymbols, managers = rootScope.managers, useManagers, threadId } = options;
        let title = '';
        if (peerId.isUser()) {
            const user = useManagers ? await managers.appUsersManager.getUser(peerId.toUserId()) : apiManagerProxy.getUser(peerId.toUserId());
            if (user) {
                if (((_a = user.pFlags) === null || _a === void 0 ? void 0 : _a.bot_forum_view) && threadId) {
                    const topic = await managers.dialogsStorage.getForumTopic(peerId, threadId);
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
                const topic = await managers.dialogsStorage.getForumTopic(peerId, threadId);
                title = (topic === null || topic === void 0 ? void 0 : topic.title) || '';
            }
            if (!title) {
                const chat = (useManagers ? await managers.appChatsManager.getChat(peerId.toChatId()) : apiManagerProxy.getChat(peerId.toChatId()));
                if (username) {
                    const username = getPeerActiveUsernames(chat)[0] || '';
                    if (username)
                        title = '@' + username;
                }
                else {
                    const monoforumTitle = !plainText ? await getTitleIfMonoforum(chat, useManagers ? managers : undefined) : undefined;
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
    }
