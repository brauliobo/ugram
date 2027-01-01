import backend from '@backend';
import {BackendErrorKind, RequestPeerKind} from '@backend/model';
import showCreateBotPopup from '@components/popups/createBot';
import selectRequestPeers from '@components/popups/requestPeer';
import {toastNew} from '@components/toast';
import {wrapFormattedDuration} from '@components/wrappers/wrapDuration';
import formatDuration from '@helpers/formatDuration';

function createRequestedBot(peerId, rules) {
  return new Promise((resolve) => {
    const popup = showCreateBotPopup({
      requestingPeerId: peerId,
      suggestedBotName: rules.suggestedName,
      suggestedUsername: rules.suggestedUsername,
      onCreate: async({name, username}) => {
        const result = await backend.bots.createManagedBot({managerId: peerId, botName: name, username});
        if(result.status === 'wait') {
          toastNew({
            langPackKey: 'CreateBot.TooManyBotsCreated',
            langPackArguments: [wrapFormattedDuration(formatDuration(result.waitTime))]
          });
          return true;
        }
        if(result.status === 'error') {
          toastNew({langPackKey: 'CreateBot.FailedToCreate'});
          return false;
        }
        resolve([result.user.id.toPeerId()]);
        return true;
      }
    });
    popup.addEventListener('close', () => resolve());
  });
}

export default async function shareRequestedPeers(button, peerId, source) {
  const {buttonId, peerType} = backend.model.keyboard.buttonDetails(button);
  const kind = backend.model.keyboard.requestPeerKind(peerType);
  const requestedPeerIds = kind === RequestPeerKind.CREATE_BOT ?
    await createRequestedBot(peerId, backend.model.keyboard.requestPeerRules(peerType)) :
    await selectRequestPeers({button, requestingPeerId: peerId});
  if(!requestedPeerIds) return 'USER_DECLINED';
  try {
    await backend.bots.sendRequestedPeer({peerId, buttonId, requestedPeerIds, source});
    return true;
  } catch(error) {
    const noRights = backend.model.error.kind(error) === BackendErrorKind.INVITE_PERMISSION_REQUIRED;
    const rightsKey = kind === RequestPeerKind.BROADCAST ? 'Error.RequestPeer.NoRights.Channel' : 'Error.RequestPeer.NoRights.Group';
    toastNew({langPackKey: noRights ? rightsKey : 'Error.AnError'});
    return error.type || 'UNKNOWN_ERROR';
  }
}
