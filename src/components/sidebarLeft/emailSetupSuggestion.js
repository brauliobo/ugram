import {showEmailSetupPopup} from '@components/popups/emailSetup';
import {toastNew} from '@components/toast';
import rootScope from '@lib/rootScope';
import {usePendingSuggestions} from '@stores/promo';
const EMAIL_SETUP_KEY = 'SETUP_LOGIN_EMAIL';
const EMAIL_SETUP_KEY_NOSKIP = 'SETUP_LOGIN_EMAIL_NOSKIP';
export default function createEmailSetupSuggestion(options = {}) {
  const pendingSuggestions = options.pendingSuggestions || usePendingSuggestions();
  const managers = options.managers || rootScope.managers;
  let disposed = false;
  let request = 0;

  async function check(nextSuggestions) {
    if(disposed || (!nextSuggestions.has(EMAIL_SETUP_KEY) && !nextSuggestions.has(EMAIL_SETUP_KEY_NOSKIP))) return;
    const currentRequest = ++request;
    const [data, passwordState] = await Promise.all([
      managers.appPromoManager.getPromoData(true),
      managers.passwordManager.getState()
    ]);
    if(disposed || currentRequest !== request) return;
    if(passwordState.login_email_pattern && !passwordState.email_unconfirmed_pattern) return;
    const noskip = data.pendingSuggestions.includes(EMAIL_SETUP_KEY_NOSKIP);
    if(!data.pendingSuggestions.includes(EMAIL_SETUP_KEY) && !noskip) return;
    showEmailSetupPopup({
      noskip,
      purpose: {_: 'emailVerifyPurposeLoginChange'},
      onDismiss: () => {
        if(!noskip) void managers.appPromoManager.dismissSuggestion(EMAIL_SETUP_KEY);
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
