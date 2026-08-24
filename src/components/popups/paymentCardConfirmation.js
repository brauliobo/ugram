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
import placeCaretAtEnd from '@helpers/dom/placeCaretAtEnd';
import { InputState } from '@components/inputField';
import PasswordInputField from '@components/passwordInputField';
import SettingSection from '@components/settingSection';
import { PaymentButton } from '@components/popups/payment';
export default class PopupPaymentCardConfirmation extends PopupElement {
    constructor(card, passwordState) {
        var _a;
        super('popup-payment popup-payment-card-confirmation', {
            closable: true,
            overlayClosable: true,
            body: true,
            scrollable: true,
            title: 'Checkout.PasswordEntry.Title'
        });
        const section = new SettingSection({ noDelimiter: true, noShadow: true, caption: 'Checkout.PasswordEntry.Text', captionArgs: [card] });
        const passwordInputField = new PasswordInputField({ labelText: (_a = passwordState.hint) !== null && _a !== void 0 ? _a : '' });
        section.content.append(passwordInputField.container);
        this.scrollable.append(section.container);
        const onInput = () => {
            payButton.disabled = !passwordInputField.value;
            passwordInputField.setState(InputState.Neutral);
        };
        passwordInputField.input.addEventListener('input', onInput);
        const payButton = PaymentButton({
            key: 'Checkout.PasswordEntry.Pay',
            onClick: () => __awaiter(this, void 0, void 0, function* () {
                try {
                    const inputCheckPassword = yield this.managers.passwordManager.getInputCheckPassword(passwordInputField.value, passwordState);
                    const tmpPassword = yield this.managers.passwordManager.getTmpPassword(inputCheckPassword, 60);
                    this.dispatchEvent('finish', tmpPassword);
                    this.hide();
                }
                catch (err) {
                    if (err.type === 'PASSWORD_HASH_INVALID') {
                        err.handled = true;
                        passwordInputField.setError('PASSWORD_HASH_INVALID');
                    }
                    throw err;
                }
            })
        });
        this.body.append(this.btnConfirmOnEnter = payButton);
        onInput();
        this.show();
        placeCaretAtEnd(passwordInputField.input);
    }
}
