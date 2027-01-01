import confirmationPopup from '@components/confirmationPopup';
import showPickUserPopup from '@components/popups/pickUser';
import {passwordPopup} from '@components/popups/password';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import makeError from '@helpers/makeError';
import rootScope from '@lib/rootScope';
import backend from '@backend';
import {ParticipantsFilterKind} from '@backend/model';

function pickOwner(chatId, futureOwner) {
  return new Promise((resolve) => {
    let selected = false;
    showPickUserPopup({
      channelParticipantsFilter: (q) => backend.model.input.participantsFilter(ParticipantsFilterKind.SEARCH, q),
      prependPeerIds: futureOwner ? [futureOwner.id.toPeerId(false)] : undefined,
      peerId: chatId.toPeerId(true),
      channelParticipantsUpdateFilter: () => true,
      exceptSelf: true,
      multiSelect: false,
      onClose: () => {
        if(!selected) resolve(undefined);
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

export async function transferChatOwnership({chatId, userId, leave = false}) {
  if(!await backend.chats.canTransferOwnership(chatId.toPeerId(true))) {
    throw makeError('CHAT_CREATOR_REQUIRED');
  }
  if(!userId) {
    let futureOwner;
    try {
      futureOwner = await backend.chats.getNextOwnerOnLeave(chatId.toPeerId(true));
    }
    catch(error) {
      if(leave) return backend.chats.leave(chatId.toPeerId(true));
      throw error;
    }
    userId = await pickOwner(chatId, futureOwner);
  }
  if(!userId) return false;
  const peerTitle = await wrapPeerTitle({peerId: chatId.toPeerId(true)});
  const ownerTitle = await wrapPeerTitle({peerId: userId});
  try {
    await confirmationPopup({
      button: {langKey: 'ChatOwnershipTransfer'},
      descriptionLangArgs: [peerTitle, ownerTitle],
      descriptionLangKey: 'ChatOwnershipDescription',
      rejectWithReason: true,
      titleLangKey: 'ChatOwnershipTitle'
    });
  } catch(error) {
    if(error === 'canceled' || error === 'closed') return false;
    throw error;
  }
  try {
    return await passwordPopup({
      button: {langKey: 'Confirm'},
      descriptionLangArgs: [peerTitle],
      descriptionLangKey: 'ChatOwnershipPasswordDescription',
      titleLangKey: 'ChatOwnershipPasswordTitle',
      callback: (password) => leave ?
        backend.chats.transferChatOwnershipAndLeave(chatId, userId, password) :
        backend.chats.editChatCreator(chatId, userId, password)
    });
  } catch(error) {
    if(error === undefined) return false;
    throw error;
  }
}

export function transferChatOwnershipAndLeave(options) {
  return transferChatOwnership({...options, leave: true});
}
