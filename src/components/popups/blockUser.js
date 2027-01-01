import PeerTitle from '@components/peerTitle';
import confirmationPopup, {ignoreConfirmationCancel} from '@components/confirmationPopup';
import {toastNew} from '@components/toast';
import backend from '@backend';

export async function confirmBlock(peerId, {showReport, showDelete, reply}) {
  const options = [
    showReport && ['reportSpam', 'DeleteReportSpam'],
    showDelete && ['deleteChat', 'DeleteThisChat'],
    reply && ['deleteMessage', 'BlockReply.DeleteMessage'],
    reply && ['deleteHistory', 'BlockReply.DeleteHistory']
  ].filter(Boolean);
  const checked = await confirmationPopup({
    peerId,
    titleLangKey: 'BlockUser',
    descriptionLangKey: 'AreYouSureBlockContact2',
    descriptionLangArgs: [new PeerTitle({peerId}).element],
    button: {langKey: 'BlockUser', isDanger: true},
    checkboxes: options.map(([, text]) => ({text, checked: true})),
    rejectWithReason: true
  }).catch((error) => {
    ignoreConfirmationCancel(error);
    return null;
  });
  if(checked === null) return;
  return Object.fromEntries(options.map(([key], index) => [key, checked[index]]));
}

export async function blockReplyAuthor(message) {
  const peerId = backend.model.message.forwardInfo(message).fromPeerId;
  const choices = await confirmBlock(peerId, {showReport: true, reply: true});
  if(!choices) return;
  try {
    await backend.messages.blockReplyAuthor({messageId: message.mid, ...choices});
    toastNew({langPackKey: 'UserBlocked'});
  } catch {
    toastNew({langPackKey: 'Error.AnError'});
  }
}
