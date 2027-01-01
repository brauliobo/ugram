import PaidMessagesInterceptor, {PAYMENT_REJECTED} from '@components/chat/paidMessagesInterceptor';
import {showSharingPickerPopup} from '@components/popups/pickUser';
import {toastNew} from '@components/toast';
import backend from '@backend';
import {ChatRight, InputMediaKind} from '@backend/model';

export function handleShareStory({peerId: author, story}) {
  showSharingPickerPopup({
    onSelect: async([{peerId, monoforumThreadId}]) => {
      const payment = await PaidMessagesInterceptor.prepareStarsForPayment({messageCount: 1, peerId});
      if(payment === PAYMENT_REJECTED) throw new Error('Payment rejected');
      await backend.messages.sendStory({
        peerId,
        inputMedia: backend.model.input.media({kind: InputMediaKind.STORY, id: story.id, peerId: author}),
        confirmedPaymentResult: payment,
        replyToMonoforumPeerId: monoforumThreadId
      });
      toastNew({langPackKey: 'Story.Shared'});
    },
    chatRightsActions: [ChatRight.SEND_MEDIA]
  });
}
