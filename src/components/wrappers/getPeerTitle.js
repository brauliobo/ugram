import _limitSymbols from '@helpers/string/limitSymbols';
import I18n from '@lib/langPack';
import apiManagerProxy from '@lib/apiManagerProxy';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import rootScope from '@lib/rootScope';
import backend from '@backend';
async function getTitleIfMonoforum(chat, accountBackend) {
        if (!backend.model.peer.isMonoforum(chat) || !chat.linked_monoforum_id)
            return;
        const peerId = chat.linked_monoforum_id.toPeerId();
        const linkedChannel = (accountBackend ? await accountBackend.chats.getChat(peerId.toChatId()) : apiManagerProxy.getChat(peerId.toChatId()));
        return linkedChannel === null || linkedChannel === void 0 ? void 0 : linkedChannel.title;
    }
export default async function getPeerTitle(options) {
        const { peerId = rootScope.myId, plainText, onlyFirstName, username, limitSymbols, useManagers, threadId, accountBackend = backend } = options;
        const useAsync = useManagers || options.accountBackend !== undefined;
        let title = '';
        if (peerId.isUser()) {
            const user = useAsync ? await accountBackend.users.getUser(peerId.toUserId()) : apiManagerProxy.getUser(peerId.toUserId());
            if (user) {
                if (backend.model.peer.isBotForumView(user) && threadId) {
                    const topic = await accountBackend.dialogs.getForumTopic(peerId, threadId);
                    title = (topic === null || topic === void 0 ? void 0 : topic.title) || '';
                }
                else if (username) {
                    const username = backend.model.peer.activeUsernames(user)[0] || '';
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
                title = !user || backend.model.peer.isDeleted(user) ? I18n.format(onlyFirstName ? 'Deleted' : 'HiddenName', true) : backend.model.peer.activeUsernames(user)[0] || '';
            else
                title = title.trim();
        }
        else {
            if (threadId) {
                const topic = await accountBackend.dialogs.getForumTopic(peerId, threadId);
                title = (topic === null || topic === void 0 ? void 0 : topic.title) || '';
            }
            if (!title) {
                const chat = (useAsync ? await accountBackend.chats.getChat(peerId.toChatId()) : apiManagerProxy.getChat(peerId.toChatId()));
                if (username) {
                    const username = backend.model.peer.activeUsernames(chat)[0] || '';
                    if (username)
                        title = '@' + username;
                }
                else {
                    const monoforumTitle = !plainText ? await getTitleIfMonoforum(chat, useAsync ? accountBackend : undefined) : undefined;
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
