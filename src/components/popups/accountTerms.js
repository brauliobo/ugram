import backend from '@backend';
import PopupPeer from '@components/popups/peer';
import confirmationPopup, {isConfirmationCanceled} from '@components/confirmationPopup';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import {toastNew} from '@components/toast';
import './accountTerms.scss';

class AccountTerms extends PopupPeer {
  constructor(terms) {
    const age = terms.minimumAge && {text: 'TermsOfServiceAge', textArgs: [terms.minimumAge]};
    super('popup-account-terms', {
      titleLangKey: 'TermsOfService',
      description: wrapRichText(terms.text, {entities: terms.entities}),
      scrollable: true,
      overlayClosable: false,
      checkboxes: age && [age],
      buttons: [{
        langKey: 'TermsOfServiceAgree',
        onlyWithCheckbox: age,
        callback: () => this.resolveTerms(() => backend.account.acceptTerms(terms.id))
      }, {
        langKey: 'Decline',
        isCancel: true,
        callback: () => this.resolveTerms(async() => {
          await confirmationPopup({
            titleLangKey: 'TermsOfServiceDelete',
            descriptionLangKey: 'TermsOfServiceDecline',
            button: {langKey: 'TermsOfServiceDelete', isDanger: true}
          });
          if(!await backend.account.deleteAccount('Declined terms of service')) return false;
          await backend.session.logOut();
          return true;
        })
      }]
    });
    this.scrollable.append(this.description);
    this.header.after(this.scrollable.container);
    this.show();
  }

  async resolveTerms(action) {
    try {
      this.resolved = await action();
      if(this.resolved) return true;
      toastNew({langPackKey: 'Error.AnError'});
    } catch(error) {
      if(!isConfirmationCanceled(error)) toastNew({langPackKey: 'Error.AnError'});
    }
    return false;
  }

  destroy() {
    if(!this.resolved) return false;
    return super.destroy();
  }
}

export async function checkTerms() {
  let update;
  try {
    update = await backend.account.getTermsUpdate();
  } catch(error) {
    console.error(error);
    window.setTimeout(checkTerms, 10000);
    return;
  }
  const {expires, terms} = update;
  if(terms) {
    const popup = new AccountTerms(terms);
    popup.addEventListener('close', checkTerms);
    return;
  }
  const delay = Math.max(10000, Math.min(86400000, expires * 1000 - Date.now()));
  window.setTimeout(checkTerms, delay);
}
