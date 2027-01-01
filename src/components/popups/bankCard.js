import backend from '@backend';
import Button from '@components/button';
import PopupElement from '@components/popups';
import PopupPeer from '@components/popups/peer';
import {toastNew} from '@components/toast';
import {copyTextToClipboard} from '@helpers/clipboard';
import safeWindowOpen from '@helpers/dom/safeWindowOpen';
import {i18n} from '@lib/langPack';

export default async function showBankCard(number) {
  const popup = PopupElement.createPopup(PopupPeer, 'popup-bank-card', {
    titleLangKey: 'PaymentCardNumber',
    descriptionLangKey: 'Loading',
    buttons: [{
      langKey: 'PaymentBankCopy',
      callback: async() => {
        await copyTextToClipboard(number);
        toastNew({langPackKey: 'TextCopied'});
      }
    }]
  });
  popup.show();
  let bank;
  try {
    bank = await backend.payments.getBankCardDetails(number);
  } catch{
    popup.description.replaceChildren(i18n('PaymentBankUnavailable'));
    return;
  }
  popup.description.replaceChildren(bank.title);
  for(const link of bank.links) {
    const button = Button('btn-primary btn-primary-transparent primary', {icon: 'link'});
    button.append(link.name);
    button.onclick = () => {
      popup.hide();
      safeWindowOpen(link.url);
    };
    popup.description.append(button);
  }
}
