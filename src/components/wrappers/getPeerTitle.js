import _limitSymbols from '@helpers/string/limitSymbols';
import I18n from '@lib/langPack';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import rootScope from '@lib/rootScope';
import backend from '@backend';

async function getTitleIfMonoforum(chat, activeBackend, useAsync) {
  const peerModel = activeBackend.model.peer;
  if(!peerModel.isMonoforum(chat) || !chat.linked_monoforum_id)
    return;
  const peerId = chat.linked_monoforum_id.toPeerId();
  const linkedChannel = useAsync ?
    await activeBackend.chats.getChat(peerId.toChatId()) :
    activeBackend.chats.peekChat(peerId.toChatId());
  return peerModel.title(linkedChannel) || undefined;
}

export default async function getPeerTitle(options) {
  const {peerId = rootScope.myId, plainText, onlyFirstName, username, limitSymbols, useManagers, threadId, accountBackend = backend} = options;
  const peerModel = accountBackend.model.peer;
  const useAsync = useManagers || options.accountBackend !== undefined;
  let title = '';
  if(peerId.isUser()) {
    const user = useAsync ?
      await accountBackend.users.getUser(peerId.toUserId()) :
      accountBackend.users.peekUser(peerId.toUserId());
    if(user) {
      if(peerModel.isBotForumView(user) && threadId) {
        const topic = await accountBackend.dialogs.getForumTopic(peerId, threadId);
        title = topic?.title || '';
      }
      else if(username) {
        const activeUsername = peerModel.activeUsernames(user)[0] || '';
        if(activeUsername)
          title = '@' + activeUsername;
      }
      else {
        const firstName = peerModel.firstName(user);
        const lastName = peerModel.lastName(user);
        if(firstName)
          title += firstName;
        if(lastName && (!onlyFirstName || !title))
          title += ' ' + lastName;
      }
    }
    if(!title)
      title = !user || peerModel.isDeleted(user) ?
        I18n.format(onlyFirstName ? 'Deleted' : 'HiddenName', true) :
        peerModel.activeUsernames(user)[0] || '';
    else
      title = title.trim();
  }
  else {
    if(threadId) {
      const topic = await accountBackend.dialogs.getForumTopic(peerId, threadId);
      title = topic?.title || '';
    }
    if(!title) {
      const chat = useAsync ?
        await accountBackend.chats.getChat(peerId.toChatId()) :
        accountBackend.chats.peekChat(peerId.toChatId());
      if(username) {
        const activeUsername = peerModel.activeUsernames(chat)[0] || '';
        if(activeUsername)
          title = '@' + activeUsername;
      }
      else {
        const monoforumTitle = !plainText ? await getTitleIfMonoforum(chat, accountBackend, useAsync) : undefined;
        title = monoforumTitle || peerModel.title(chat) || '';
      }
    }
    if(onlyFirstName) {
      title = title.split(' ')[0];
    }
  }
  if(limitSymbols !== undefined) {
    title = _limitSymbols(title, limitSymbols, limitSymbols);
  }
  return plainText ? title : wrapEmojiText(title);
}
