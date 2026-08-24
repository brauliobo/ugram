import PopupElement from '.';
import appImManager from '@lib/appImManager';
import TelegramWebView from '@components/telegramWebView';
export function createVerificationIframe(options) {
    const result = new TelegramWebView(Object.assign(Object.assign({}, options), { sandbox: 'allow-forms allow-scripts allow-same-origin allow-modals' }));
    const { iframe } = result;
    iframe.allow = 'payment';
    iframe.classList.add('payment-verification');
    return result;
}
export default class PopupPaymentVerification extends PopupElement {
    constructor(url, openPathAfter) {
        super('popup-payment popup-payment-verification', {
            closable: true,
            overlayClosable: true,
            body: true,
            title: 'Checkout.WebConfirmation.Title'
        });
        this.url = url;
        this.openPathAfter = openPathAfter;
        this.d();
    }
    d() {
        const telegramWebView = this.telegramWebView = createVerificationIframe({
            url: this.url
        });
        telegramWebView.addEventListener('web_app_open_tg_link', (e) => {
            this.dispatchEvent('finish');
            this.hide();
            if (this.openPathAfter) {
                appImManager.openUrl('https://t.me' + e.path_full);
            }
        });
        this.body.append(telegramWebView.iframe);
        this.show();
        telegramWebView.onMount();
    }
    destroy() {
        this.telegramWebView.destroy();
        return super.destroy();
    }
}
