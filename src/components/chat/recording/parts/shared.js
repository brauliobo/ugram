import {getOverlayRoot} from '@helpers/appWindow';
import {POSTING_NOT_ALLOWED_MAP} from '@components/chat/input/shared';
import {toast, toastNew} from '@components/toast';
import appNavigationController from '@components/appNavigationController';
import findUpClassName from '@helpers/dom/findUpClassName';
import {simulateClickEvent} from '@helpers/dom/clickEvent';
import PopupPeer from '@components/popups/peer';
import PopupElement from '@components/popups';
import {PAYMENT_REJECTED} from '@components/chat/paidMessagesInterceptor';
import cancelEvent from '@helpers/dom/cancelEvent';
import {ChatRight} from '@backend/model';
export {
  buildTrimMetadata,
  computeMinTrimSpanRatio,
  formatTrimmedDuration,
  getTrimBoundsSec
} from '@components/chat/recording/parts/trimUtils';

export const RECORD_MIN_TIME = 500;
// Max duration of a round video note. Matches the cap official clients enforce
// (`60s`); the recorder stops automatically when the progress ring fills.
export const VIDEO_RECORD_MAX_MS = 60000;
// Mirrors the module-local CLASS_NAME in input.js (`'chat-input'`). The
// outside-click guards installed while recording test the click target against
// this class to decide whether a click is "inside" the chat input.
export const CLASS_NAME = 'chat-input';

export function showDiscardRecordingPopup(recording) {
  PopupElement.createPopup(PopupPeer, 'popup-cancel-record', {
    titleLangKey: 'DiscardVoiceMessageTitle',
    descriptionLangKey: 'DiscardVoiceMessageDescription',
    buttons: [{
      langKey: 'DiscardVoiceMessageAction',
      callback: () => {
        simulateClickEvent(recording.input.btnCancelRecord);
      }
    }, {
      langKey: 'Continue',
      isCancel: true
    }]
  }).show();
}

export function attachRecordingDismissGuards(recording, extraAllowedClassName) {
  const showDiscardPopup = () => showDiscardRecordingPopup(recording);
  recording.recordingOverlayListener = recording.input.listenerSetter.add(getOverlayRoot())('mousedown', (e) => {
    if(!findUpClassName(e.target, CLASS_NAME) &&
      !findUpClassName(e.target, 'popup-cancel-record') &&
      (!extraAllowedClassName || !findUpClassName(e.target, extraAllowedClassName))) {
      cancelEvent(e);
      showDiscardPopup();
    }
  }, {capture: true, passive: false});
  appNavigationController.pushItem(recording.recordingNavigationItem = {
    type: 'voice',
    onPop: () => {
      setTimeout(() => {
        showDiscardPopup();
      }, 0);
      return false;
    }
  });
}

export function cleanupRecordingGuards(recording) {
  if(recording.releaseMediaPlayback) {
    recording.releaseMediaPlayback();
    recording.releaseMediaPlayback = undefined;
  }
  if(recording.recordingOverlayListener) {
    recording.input.listenerSetter.remove(recording.recordingOverlayListener);
    recording.recordingOverlayListener = undefined;
  }
  if(recording.recordingNavigationItem) {
    appNavigationController.removeItem(recording.recordingNavigationItem);
    recording.recordingNavigationItem = undefined;
  }
}

export async function checkCanStartRecording(recording) {
  const isAnyChat = recording.input.chat.peerId.isAnyChat();
  const isEphemeral = recording.input.isEphemeralComposerMode();
  const flag = ChatRight.SEND_VOICES;
  if(!isEphemeral && isAnyChat && !(await recording.input.chat.canSend(flag))) {
    toastNew({langPackKey: POSTING_NOT_ALLOWED_MAP[flag]});
    return false;
  }
  if(!isEphemeral && (await recording.input.showSlowModeTooltipIfNeeded())) {
    return false;
  }
  return true;
}

export async function prepareRecordingSendingParams(recording) {
  const sendingParams = {
    ...recording.input.chat.getMessageSendingParams(),
    ...recording.pinnedEphemeralSendingParams
  };
  const isEphemeral = !!sendingParams.ephemeral;
  recording.pinnedEphemeralSendingParams = undefined;
  if(!isEphemeral) {
    const preparedPaymentResult = await recording.input.paidMessageInterceptor.prepareStarsForPayment(1);
    if(preparedPaymentResult === PAYMENT_REJECTED) {
      return undefined;
    }
    sendingParams.confirmedPaymentResult = preparedPaymentResult;
  }
  return {sendingParams, isEphemeral};
}

export function handleRecorderStartError(recording, err, label) {
  switch(err.name) {
    case 'NotAllowedError': {
      toastNew({langPackKey: 'NoMicrophoneAccess'});
      break;
    }
    case 'NotReadableError': {
      toast(err.message);
      break;
    }
    default: {
      console.error(`${label} start error:`, err, err.name, err.message);
      toast(err.message || err.name);
      break;
    }
  }
  recording.setRecording(false);
  recording.input.chatInput.classList.remove('is-locked');
}
