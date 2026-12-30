import PopupElement from '.';
import safeAssign from '@helpers/object/safeAssign';
import { fastRaf } from '@helpers/schedulers';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import WebApp from '@components/webApp';
import './payment.scss';
import './paymentVerification.scss';
import './webApp.scss';
export default class PopupWebApp extends PopupElement {
    constructor(options) {
        super('popup-payment popup-payment-verification popup-web-app', {
            closable: true,
            overlayClosable: true,
            body: true,
            title: true,
            onBackClick: () => this.webApp.onBackClick(),
            isConfirmationNeededOnClose: () => this.webApp.isConfirmationNeededOnClose()
        });
        safeAssign(this, options);
        if (options.onClose) {
            this.addEventListener('close', options.onClose);
        }
        this.webApp = new WebApp(Object.assign(Object.assign({}, options), { header: this.header, title: this.title, body: this.body, forceHide: this.forceHide.bind(this), onBackStatus: (visible) => this.btnCloseAnimatedIcon.classList.toggle('state-back', visible) }));
        const btnMenu = ButtonMenuToggle({
            listenerSetter: this.listenerSetter,
            buttons: this.webApp.getMenuButtons(),
            direction: 'bottom-left'
        });
        this.title.after(btnMenu);
        this.webApp.init(() => {
            this.show();
            fastRaf(() => {
                this.container.style.setProperty('--browser-width', `${this.container.clientWidth}px`);
            });
        });
    }
    destroy() {
        this.webApp.destroy();
        return super.destroy();
    }
}
