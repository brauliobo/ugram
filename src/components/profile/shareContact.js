import PaidMessagesInterceptor, {PAYMENT_REJECTED} from '@components/chat/paidMessagesInterceptor';
import PeerTitle from '@components/peerTitle';
import PopupElement from '@components/popups';
import PopupPeer from '@components/popups/peer';
import {showSharingPickerPopup} from '@components/popups/pickUser';
import backend from '@backend';

export default function showShareContactPicker({contactPeerId, managers, appImManager}) {
  showSharingPickerPopup({
    onSelect: async(chosen) => {
      const {peerId, monoforumThreadId} = chosen[0];
      const confirmedPaymentResult = await PaidMessagesInterceptor.prepareStarsForPayment({
        messageCount: 1,
        peerId
      });
      if(confirmedPaymentResult === PAYMENT_REJECTED) {
        throw new Error('Contact sharing payment rejected');
      }

      const send = () => {
        backend.messages.sendContact({
          peerId,
          contactPeerId,
          confirmedPaymentResult,
          monoforumThreadId
        });
        appImManager.setInnerPeer({peerId});
      };
      if(confirmedPaymentResult) {
        send();
        return;
      }

      return new Promise((resolve, reject) => {
        PopupElement.createPopup(PopupPeer, '', {
          titleLangKey: 'SendMessageTitle',
          descriptionLangKey: 'SendContactToGroupText',
          descriptionLangArgs: [new PeerTitle({peerId, dialog: true}).element],
          buttons: [{
            langKey: 'Send',
            callback: () => {
              resolve();
              send();
            }
          }, {
            langKey: 'Cancel',
            callback: () => reject(new Error('Contact sharing cancelled')),
            isCancel: true
          }],
          peerId,
          overlayClosable: true
        }).show();
      });
    }
  });
}
