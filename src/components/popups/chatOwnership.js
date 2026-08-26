import confirmationPopup from '@components/confirmationPopup';
import showPickUserPopup from '@components/popups/pickUser';
import {passwordPopup} from '@components/popups/password';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import makeError from '@helpers/makeError';
import rootScope from '@lib/rootScope';

function pickOwner(chatId, managers, futureOwner) {
  return new Promise((resolve, reject) => {
    let selected = false;
    showPickUserPopup({
      channelParticipantsFilter: (q) => ({_: 'channelParticipantsSearch', q}),
      prependPeerIds: futureOwner ? [futureOwner.id.toPeerId(false)] : undefined,
      peerId: chatId.toPeerId(true),
      channelParticipantsUpdateFilter: () => true,
      exceptSelf: true,
      managers,
      multiSelect: false,
      onClose: () => {
        if(!selected) reject();
      },
      onSelect: (choices) => {
        const choice = choices[0];
        if(!choice) return;
        selected = true;
        resolve(choice.peerId);
      },
      peerType: ['channelParticipants'],
      placeholder: 'SearchPlaceholder',
      titleLangKey: 'ChatOwnershipSelectOwner'
    });
  });
}

export async function transferChatOwnership({chatId, userId, managers = rootScope.managers, leave = false}) {
  if(!await managers.appChatsManager.canTransferOwnership(chatId)) {
    throw makeError('CHAT_CREATOR_REQUIRED');
  }
  if(!userId) {
    let futureOwner;
    try {
      futureOwner = await managers.appChatsManager.getFutureChatCreatorAfterLeave(chatId);
    }
    catch(error) {
      if(leave) return managers.appChatsManager.leave(chatId);
      throw error;
    }
    userId = await pickOwner(chatId, managers, futureOwner);
  }
  if(!userId) return false;
  const peerTitle = await wrapPeerTitle({peerId: chatId.toPeerId(true)});
  const ownerTitle = await wrapPeerTitle({peerId: userId});
  await confirmationPopup({
    button: {langKey: 'ChatOwnershipTransfer'},
    descriptionLangArgs: [peerTitle, ownerTitle],
    descriptionLangKey: 'ChatOwnershipDescription',
    titleLangKey: 'ChatOwnershipTitle'
  });
  return passwordPopup({
    button: {langKey: 'Confirm'},
    descriptionLangArgs: [peerTitle],
    descriptionLangKey: 'ChatOwnershipPasswordDescription',
    managers,
    titleLangKey: 'ChatOwnershipPasswordTitle',
    callback: (password) => leave ?
      managers.appChatsManager.transferChatOwnershipAndLeave(chatId, userId, password) :
      managers.appChatsManager.editChatCreator(chatId, userId, password)
  });
}

export function transferChatOwnershipAndLeave(options) {
  return transferChatOwnership(Object.assign(Object.assign({}, options), {leave: true}));
}
