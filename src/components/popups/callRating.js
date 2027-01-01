import {VueRegionMode} from '@/vue';
import {createVuePopup, withCancelButton} from '@components/popups/vuePopupLifecycle';
import CallRating from '@components/popups/CallRating.vue';
import backend from '@backend';

export default function showCallRating({feedbackId, video}) {
  let feedback;
  const buttons = (disabled) => withCancelButton([{
    langKey: 'Send',
    isDefault: true,
    disabled,
    testId: 'send-call-rating',
    callback: () => feedback ? backend.calls.rate({feedbackId, ...feedback}) : false
  }]);
  const popup = createVuePopup({
    titleLangKey: 'VoipRateCallAlert',
    bodyComponent: CallRating,
    bodyProps: {
      video,
      onChange(value) {
        if(!feedback) popup.update({buttons: buttons(false)});
        feedback = value;
      }
    },
    buttons: buttons(true),
    closable: true,
    mode: VueRegionMode.PURE_VAPOR,
    showAvatar: false,
    keepBodyWhileLoading: true,
    testId: 'call-rating'
  });
  popup.show();
}
