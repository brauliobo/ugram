import confirmationPopup from '@components/confirmationPopup';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import apiManagerProxy from '@lib/apiManagerProxy';
import {toastNew} from '@components/toast';
import rootScope from '@lib/rootScope';
import backend from '@backend';

/**
 * The clear-history confirmation, shaped like tdesktop's `DeleteMessagesBox` in its
 * `justClear` mode. The checkbox is the `PeerData::canRevokeFullHistory` half: a plain
 * private chat (never a bot, never ourselves) and a group we created. A broadcast has no
 * checkbox at all — clearing it is always for everyone, which is why only someone who may
 * delete its messages is offered the item in the first place.
 */
export default async function clearHistoryWithConfirmation(options) {
  const {peerId} = options;
  const peer = apiManagerProxy.getPeer(peerId);
  if(!backend.model.peer.canClearHistory(peer)) {
    return false;
  }

  // `canClearHistory` has already ruled out everything else this peer could be
  const chat = backend.model.peer.isChat(peer) || backend.model.peer.isChannel(peer) ? peer : undefined;
  const isBroadcast = backend.model.peer.isBroadcastChannel(chat) && !backend.model.peer.isForbidden(chat);

  let descriptionLangKey,
    descriptionLangArgs,
    checkbox;
  if(backend.model.peer.isUser(peer)) {
    if(peerId === rootScope.myId) {
      descriptionLangKey = 'AreYouSureClearHistorySavedMessages';
    } else {
      descriptionLangKey = 'AreYouSureClearHistoryWithUser';
      descriptionLangArgs = [await wrapPeerTitle({peerId})];

      if((!backend.model.peer.isBot(peer) || backend.model.peer.isSupport(peer)) && !backend.model.peer.isDeleted(peer)) {
        checkbox = {
          text: 'ClearHistoryOptionAlso',
          textArgs: [await getPeerTitle({peerId, plainText: true, onlyFirstName: true})]
        };
      }
    }
  } else if(isBroadcast) {
    descriptionLangKey = 'AreYouSureClearHistoryWithChannel';
    descriptionLangArgs = [await wrapPeerTitle({peerId})];
  } else {
    descriptionLangKey = 'AreYouSureClearHistory';

    if(backend.model.peer.isCreator(chat)) {
      checkbox = {text: 'DeleteMessagesOptionAlsoChat'};
    }
  }

  let revoke;
  try {
    revoke = await confirmationPopup({
      peerId,
      titleLangKey: 'AlertClearHistory',
      descriptionLangKey,
      descriptionLangArgs,
      checkbox,
      button: {
        langKey: 'AlertClearHistory',
        isDanger: true
      }
    });
  } catch{
    return false;
  }

  try {
    await backend.messages.flushHistory({
      peerId,
      justClear: true,
      revoke: isBroadcast || !!revoke
    });
    return true;
  } catch(error) {
    console.error('clear history error', error);
    toastNew({langPackKey: 'Error.AnError'});
    return false;
  }
}
