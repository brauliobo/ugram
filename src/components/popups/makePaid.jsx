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
import anchorCallback from '@helpers/dom/anchorCallback';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import placeCaretAtEnd from '@helpers/dom/placeCaretAtEnd';
import shake from '@helpers/dom/shake';
import Button from '@components/button';
import currencyStarIcon from '@components/currencyStarIcon';
import InputField from '@components/inputField';
import Section from '@components/section';
import PopupStars from '@components/popups/stars';
export function InputStarsField(options) {
    const inputField = new InputField({
        inputMode: 'numeric',
        label: options.label,
        placeholder: options.placeholder,
        plainText: true,
        withLinebreaks: false
    });
    inputField.container.classList.add('popup-make-paid-input');
    const star = currencyStarIcon();
    star.classList.add('popup-make-paid-star');
    inputField.container.append(star);
    const onInput = () => {
        var _a;
        const value = '' + +inputField.value;
        let newValue = value.replace(/[^0-9]/g, '');
        if (+newValue > options.max) {
            newValue = '' + options.max;
        }
        inputField.setValueSilently(newValue);
        (_a = options.onValue) === null || _a === void 0 ? void 0 : _a.call(options, +newValue);
    };
    inputField.input.addEventListener('input', onInput);
    options.middleware.onDestroy(() => {
        inputField.input.removeEventListener('input', onInput);
    });
    return inputField;
}
export default class PopupMakePaid extends PopupElement {
    constructor(onSave, editingFrom) {
        super('popup-make-paid', {
            closable: true,
            overlayClosable: true,
            body: true,
            title: 'PaidMedia.Title',
            withConfirm: 'PaidMedia.Button',
            footer: true,
            withFooterConfirm: true
        });
        this.editingFrom = editingFrom;
        this.footer.classList.add('abitlarger');
        attachClickEvent(this.btnConfirm, () => {
            const value = parseInt(this.inputField.value || '0');
            if (value > 0) {
                onSave(value);
                this.hide();
            }
            else {
                shake(this.inputField.container);
            }
        }, { listenerSetter: this.listenerSetter });
        if (editingFrom) {
            const button = Button('btn-primary btn-primary-transparent primary', { text: 'PaidMedia.KeepFree' });
            attachClickEvent(button, () => {
                onSave(0);
                this.hide();
            }, { listenerSetter: this.listenerSetter });
            this.btnConfirm.after(button);
        }
        this.d();
    }
    d() {
        return __awaiter(this, void 0, void 0, function* () {
            const appConfig = yield this.managers.apiManager.getAppConfig();
            this.appendSolid(() => {
                const inputField = this.inputField = InputStarsField({
                    middleware: this.middlewareHelper.get(),
                    label: 'PaidMedia.Enter',
                    max: appConfig.stars_paid_post_amount_max
                });
                if (this.editingFrom) {
                    inputField.value = '' + this.editingFrom;
                }
                setTimeout(() => {
                    this.show();
                    placeCaretAtEnd(inputField.input);
                }, 0);
                return (<Section caption="PaidMedia.Caption" captionArgs={[
                        anchorCallback(() => {
                            PopupElement.createPopup(PopupStars);
                        })
                    ]} noShadow noDelimiter>
          {inputField.container}
        </Section>);
            });
        });
    }
}
