import rootScope from '@lib/rootScope';
import {createAiEditorModel, getAiToneLimits} from '@components/popups/aiEditorPopup/model';

export async function getAiEditorLimits(managers = rootScope.managers) {
  const appConfig = await managers.apiManager.getAppConfig();
  return getAiToneLimits(appConfig, rootScope.premium);
}

export function createAiEditorController(options, managers = rootScope.managers) {
  return createAiEditorModel(options, {
    compose: (args) => managers.aiTonesManager.composeMessageWithAi(args),
    getTones: (force) => managers.aiTonesManager.getTones(force),
    language: options.language,
    setLanguage: options.setLanguage
  });
}

export async function confirmDeleteTone() {
  const {default: confirmationPopup} = await import('@components/confirmationPopup');
  return await confirmationPopup({
    titleLangKey: 'AiEditor.DeleteStyle.Title',
    descriptionLangKey: 'AiEditor.DeleteStyle.Description',
    button: {langKey: 'Delete', isDanger: true}
  });
}

export async function showToneError(langPackKey) {
  const {toastNew} = await import('@components/toast');
  toastNew({langPackKey});
}

export async function showPremiumFlood() {
  const {default: PopupPremium} = await import('@components/popups/premium');
  PopupPremium.show();
}

export async function shareTone(tone, managers = rootScope.managers) {
  const [paymentModule, pickerModule] = await Promise.all([
    import('@components/chat/paidMessagesInterceptor'),
    import('@components/popups/pickUser')
  ]);
  const {default: PaidMessagesInterceptor, PAYMENT_REJECTED} = paymentModule;
  const {showSharingPickerPopup} = pickerModule;
  showSharingPickerPopup({
    onSelect: async([peer]) => {
      if(!peer) return;
      const payment = await PaidMessagesInterceptor.prepareStarsForPayment({
        peerId: peer.peerId,
        messageCount: 1
      });
      if(payment === PAYMENT_REJECTED) throw new Error();
      managers.appMessagesManager.sendText({
        peerId: peer.peerId,
        threadId: peer.threadId,
        replyToMonoforumPeerId: peer.monoforumThreadId,
        text: `https://t.me/addstyle/${tone.slug}`,
        confirmedPaymentResult: payment
      });
    }
  });
}
