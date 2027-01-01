import PopupElement from '@components/popups';
import PopupPayment from '@components/popups/payment';
import PopupPeer from '@components/popups/peer';
import {toastNew} from '@components/toast';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import {debouncePopupMethod, dispatchWebViewEvent} from './helpers';
import '@components/popups/confirmation.scss';
import backend from '@backend';
import {BackendErrorKind, InvoiceKind} from '@backend/model';

const INVOICE_STATUSES = new Set(['paid', 'cancelled', 'failed', 'pending']);

const POPUP_BUTTON_LANG_KEYS = {
  cancel: 'Cancel',
  close: 'Close',
  ok: 'OK'
};

function normalizeInvoiceStatus(result) {
  if(INVOICE_STATUSES.has(result)) return result;
  return 'cancelled';
}

export function createPopupAndPaymentHandlers(webApp) {
  const openPopup = debouncePopupMethod(webApp, async(payload = {}) => {
    const {title, message = '', buttons = []} = payload;
    const normalizedButtons = Array.isArray(buttons) ? buttons.slice(0, 3) : [];
    let pressedButtonId;

    const popupButtons = normalizedButtons.map(({type = 'default', text = '', id}) => {
      const langPackKey = POPUP_BUTTON_LANG_KEYS[type];
      return {
        langKey: langPackKey,
        text: !langPackKey ? wrapEmojiText(text) : undefined,
        isCancel: true,
        isDanger: type === 'destructive',
        callback: () => {
          pressedButtonId = id;
        }
      };
    });

    const popup = PopupElement.createPopup(PopupPeer, 'popup-confirmation', {
      title: title ? wrapEmojiText(title) : undefined,
      description: wrapEmojiText(message),
      buttons: popupButtons
    });

    const waitClose = new Promise((resolve) => {
      popup.addEventListener('close', () => {
        dispatchWebViewEvent(
          webApp,
          'popup_closed',
          pressedButtonId !== undefined ? {button_id: pressedButtonId} : {}
        );
        resolve();
      });
    });

    popup.show();
    return waitClose;
  }, 'popup_closed', {});

  const openInvoice = async(payload = {}) => {
    const {slug} = payload;
    if(!slug || typeof slug !== 'string' || !backend.supports('payments.checkout')) {
      dispatchWebViewEvent(webApp, 'invoice_closed', {slug: slug || '', status: 'failed'});
      return;
    }

    try {
      const inputInvoice = backend.model.input.invoice({kind: InvoiceKind.SLUG, slug});
      const popupPayment = await PopupPayment.create({inputInvoice});
      let settled = false;
      popupPayment.addEventListener('finish', (result) => {
        if(settled) return;
        settled = true;
        dispatchWebViewEvent(webApp, 'invoice_closed', {
          slug,
          status: normalizeInvoiceStatus(result)
        });
      });
    } catch(err) {
      if(backend.model.error.kind(err) === BackendErrorKind.INVALID_INVOICE) {
        toastNew({langPackKey: 'PaymentInvoiceLinkInvalid'});
      }
      dispatchWebViewEvent(webApp, 'invoice_closed', {slug, status: 'failed'});
    }
  };

  return {
    handlers: {
      web_app_open_invoice: openInvoice,
      web_app_open_popup: openPopup
    },
    cleanup: () => {
      openPopup.cleanup();
    }
  };
}
