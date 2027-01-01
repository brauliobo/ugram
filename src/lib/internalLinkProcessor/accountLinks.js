import backend from '@backend';
import confirmationPopup, {isConfirmationCanceled} from '@components/confirmationPopup';
import {toastNew} from '@components/toast';
import addAnchorListener from '@helpers/addAnchorListener';
import I18n from '@lib/langPack';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';

async function applyLanguage(code) {
  try {
    const language = await backend.i18n.getLanguage(code);
    await confirmationPopup({
      descriptionLangKey: 'Language.ApplyLink',
      descriptionLangArgs: [language.nativeName],
      button: {langKey: 'Apply'}
    });
    await I18n.getLangPackAndApply(language.code, true);
  } catch(error) {
    if(!isConfirmationCanceled(error)) toastNew({langPackKey: 'Error.AnError'});
  }
}

async function explainLink({element}) {
  const url = new URL(element.href);
  try {
    const info = await backend.account.explainLink(url.host || url.pathname);
    if(!info) return toastNew({langPackKey: 'Link.Unsupported'});
    await confirmationPopup({
      titleLangKey: info.updateRequired ? 'Link.UpdateRequired' : 'AppName',
      description: wrapRichText(info.message, {entities: info.entities}),
      button: {langKey: 'OK', isCancel: true}
    });
  } catch(error) {
    if(!isConfirmationCanceled(error)) toastNew({langPackKey: 'Error.AnError'});
  }
}

export function registerAccountLinks() {
  if(backend.supports('account.promo')) {
    addAnchorListener({protocol: 'tg', name: 'unknown', callback: explainLink});
  }
  if(backend.supports('i18n.remoteLangPack')) {
    addAnchorListener({name: 'setlanguage', callback: ({pathnameParams}) => applyLanguage(pathnameParams[1])});
    addAnchorListener({protocol: 'tg', name: 'setlanguage', callback: ({uriParams}) => applyLanguage(uriParams.lang)});
  }
}
