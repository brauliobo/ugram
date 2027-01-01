import backend from '@backend';
import {isConfirmationCanceled} from '@components/confirmationPopup';
import {showPickUser2Popup} from '@components/popups/pickUser';
import {createVuePopup, withCancelButton} from '@components/popups/vuePopupLifecycle';
import {toastNew} from '@components/toast';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import TextField from '@/vue/common/inputs/TextField.vue';
import I18n from '@lib/langPack';

export default async function verifyBotPeer({botId, verifier}) {
  try {
    const peerId = await showPickUser2Popup({
      peerType: ['dialogs', 'contacts'],
      titleLangKey: 'BotVerify.Title',
      filterPeerTypeBy: peer => backend.model.peer.isUser(peer) || backend.model.peer.isChannel(peer)
    });
    const [name, details] = await Promise.all([
      getPeerTitle({peerId, plainText: true}),
      backend.bots.getVerification(peerId)
    ]);
    const enabled = details.botId !== botId;
    const editable = enabled && verifier.canEdit;
    let description = verifier.description || '';
    createVuePopup({
      testId: 'bot-verify',
      peerId,
      titleLangKey: enabled ? 'BotVerify.Verify' : 'BotVerify.Remove',
      descriptionLangKey: enabled ? 'BotVerify.Confirm' : 'BotVerify.ConfirmRemove',
      descriptionArgs: [name, verifier.company],
      bodyComponent: editable ? TextField : undefined,
      bodyProps: {
        modelValue: description,
        label: I18n.format('DescriptionPlaceholder', true),
        maxlength: details.limit,
        onInput: value => description = value
      },
      keepBodyWhileLoading: true,
      buttons: withCancelButton([{
        langKey: enabled ? 'BotVerify.Verify' : 'BotVerify.Remove',
        isDanger: !enabled,
        callback: async() => {
          await backend.bots.setVerification({
            botId, peerId, enabled, customDescription: editable && description.trim() || undefined
          });
          toastNew({langPackKey: enabled ? 'BotVerify.Done' : 'BotVerify.Removed'});
        }
      }])
    }).show();
  } catch(error) {
    if(!isConfirmationCanceled(error)) toastNew({langPackKey: 'Error.AnError'});
  }
}
