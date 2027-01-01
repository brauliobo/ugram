import {showEmailSetupPopup} from '@components/popups/emailSetup';
import {toastNew} from '@components/toast';
import {usePendingSuggestions} from '@stores/promo';
import backend from '@backend';
const EMAIL_SETUP_KEY = 'SETUP_LOGIN_EMAIL';
const EMAIL_SETUP_KEY_NOSKIP = 'SETUP_LOGIN_EMAIL_NOSKIP';
export default function createEmailSetupSuggestion(options = {}) {
  const pendingSuggestions = options.pendingSuggestions || usePendingSuggestions();
  let disposed = false;
  let request = 0;

  async function check(nextSuggestions) {
    if(disposed || !backend.supports('account.loginEmail') || (!nextSuggestions.has(EMAIL_SETUP_KEY) && !nextSuggestions.has(EMAIL_SETUP_KEY_NOSKIP))) return;
    const currentRequest = ++request;
    const [data, passwordState] = await Promise.all([
      backend.account.getPromoData(true),
      backend.privacy.getTwoFactorState()
    ]);
    if(disposed || currentRequest !== request) return;
    const details = backend.model.auth.passwordDetails(passwordState);
    if(details?.loginEmailPattern && !details?.unconfirmedEmailPattern) return;
    const noskip = data.pendingSuggestions.includes(EMAIL_SETUP_KEY_NOSKIP);
    if(!data.pendingSuggestions.includes(EMAIL_SETUP_KEY) && !noskip) return;
    showEmailSetupPopup({
      noskip,
      purpose: backend.model.input.emailVerifyPurpose('login_change'),
      onDismiss: () => {
        if(!noskip) void backend.account.dismissSuggestion(EMAIL_SETUP_KEY);
      },
      onSuccess: () => toastNew({langPackKey: 'EmailSetup.SetupToast'})
    });
  }

  const runCheck = (next) => void check(next).catch(() => {});
  const unsubscribe = pendingSuggestions.subscribe(runCheck);
  runCheck(pendingSuggestions());
  return () => {
    disposed = true;
    ++request;
    unsubscribe();
  };
}
