var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import PopupElement from '.';
import { i18n } from '@lib/langPack';
import PopupPayment from '@components/popups/payment';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import CheckboxField from '@components/checkboxField';
import PopupPaymentCard from '@components/popups/paymentCard';
import deferredPromise from '@helpers/cancellablePromise';
export default class PopupPaymentMethods extends PopupElement {
    constructor(paymentForm, user, savedCard) {
        super('popup-payment popup-payment-methods', {
            closable: true,
            overlayClosable: true,
            body: true,
            title: 'PaymentMethod'
        });
        this.paymentForm = paymentForm;
        this.user = user;
        this.savedCard = savedCard;
        this.promise = deferredPromise();
        this.addEventListener('closeAfterTimeout', () => {
            this.promise.reject();
        });
        this.construct();
    }
    waitForMethodPopup() {
        return this.promise;
    }
    _construct() {
        const createRow = (title, onClick, checked) => {
            return PopupPayment.createRow({
                title,
                checkboxField: new CheckboxField({ round: true, checked }),
                clickable: () => {
                    this.hide();
                    this.promise.resolve(onClick());
                }
            });
        };
        const newCardRow = createRow(i18n('PaymentMethodNewCard'), () => {
            return PopupElement.createPopup(PopupPaymentCard, this.paymentForm, this.user);
        });
        let currentCardRow;
        if (this.savedCard) {
            const { str } = PopupPayment.getCardDetailsInfo(this.savedCard);
            const span = document.createElement('span');
            span.textContent = str;
            currentCardRow = createRow(span, () => undefined, true);
        }
        const additionalContainers = this.paymentForm.additional_methods.map((method) => {
            return createRow(wrapEmojiText(method.title), () => {
                return PopupElement.createPopup(PopupPaymentCard, this.paymentForm, this.user, undefined, method);
            }).container;
        });
        return (<>
        {newCardRow.container}
        {currentCardRow.container}
        {additionalContainers}
      </>);
    }
    construct() {
        return __awaiter(this, void 0, void 0, function* () {
            this.appendSolid(() => this._construct());
            this.show();
        });
    }
}
