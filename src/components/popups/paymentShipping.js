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
import matchEmail from '@lib/richTextProcessor/matchEmail';
import CheckboxField from '@components/checkboxField';
import InputField from '@components/inputField';
import Row from '@components/row';
import SettingSection from '@components/settingSection';
import TelInputField from '@components/telInputField';
import { PaymentButton } from '@components/popups/payment';
import { createCountryZipFields, handleInputFieldsOnChange } from '@components/popups/paymentCard';
export default class PopupPaymentShipping extends PopupElement {
    constructor(paymentForm, inputInvoice, focus) {
        super('popup-payment popup-payment-shipping', {
            closable: true,
            overlayClosable: true,
            body: true,
            scrollable: true,
            title: 'PaymentShippingInfo'
        });
        this.paymentForm = paymentForm;
        this.inputInvoice = inputInvoice;
        this.focus = focus;
        this.d();
    }
    d() {
        const paymentForm = this.paymentForm;
        const invoice = paymentForm.invoice;
        const savedInfo = this.paymentForm.saved_info;
        let addressSection, address1InputField, address2InputField, cityInputField, stateInputField, countryInputField, postcodeInputField;
        if (invoice.pFlags.shipping_address_requested) {
            addressSection = new SettingSection({ name: 'PaymentShippingAddress', noDelimiter: true, noShadow: true });
            address1InputField = new InputField({ label: 'PaymentShippingAddress1Placeholder', maxLength: 64, required: true });
            address2InputField = new InputField({ label: 'PaymentShippingAddress2Placeholder', maxLength: 64 });
            cityInputField = new InputField({ label: 'PaymentShippingCityPlaceholder', maxLength: 64, required: true });
            stateInputField = new InputField({ label: 'PaymentShippingStatePlaceholder', maxLength: 64 });
            const res = createCountryZipFields(true, true);
            countryInputField = res.countryInputField;
            postcodeInputField = res.postcodeInputField;
            addressSection.content.append(...[
                address1InputField,
                address2InputField,
                cityInputField,
                stateInputField,
                countryInputField,
                postcodeInputField
            ].filter(Boolean).map((inputField) => inputField.container));
        }
        let receiverSection;
        let nameInputField, emailInputField, telInputField;
        if ([invoice.pFlags.name_requested, invoice.pFlags.email_requested, invoice.pFlags.phone_requested].includes(true)) {
            receiverSection = new SettingSection({ name: 'PaymentShippingReceiver', noDelimiter: true, noShadow: true });
            const validateEmail = () => {
                const value = emailInputField.value;
                const match = matchEmail(value);
                if (!match || match[0].length !== value.length) {
                    return false;
                }
                return true;
            };
            const validatePhone = () => {
                return !!telInputField.value.match(/\d/);
            };
            if (invoice.pFlags.name_requested)
                nameInputField = new InputField({ label: 'PaymentShippingName', maxLength: 256, required: true });
            if (invoice.pFlags.email_requested)
                emailInputField = new InputField({ label: 'PaymentShippingEmailPlaceholder', maxLength: 64, required: true, validate: validateEmail });
            if (invoice.pFlags.phone_requested)
                telInputField = new TelInputField({ required: true, validate: validatePhone });
            receiverSection.content.append(...[
                nameInputField,
                emailInputField,
                telInputField
            ].filter(Boolean).map((inputField) => inputField.container));
        }
        const saveCheckboxField = new CheckboxField({
            text: 'PaymentShippingSave',
            checked: true
        });
        const saveRow = new Row({
            checkboxField: saveCheckboxField,
            subtitleLangKey: 'PaymentShippingSaveInfo'
        });
        (receiverSection || addressSection).content.append(saveRow.container);
        this.scrollable.append(...[addressSection, receiverSection].filter(Boolean).map((section) => section.container));
        const payButton = PaymentButton({
            key: 'PaymentInfo.Done',
            onClick: () => __awaiter(this, void 0, void 0, function* () {
                const selectedCountry = countryInputField && countryInputField.getSelected().country;
                const data = {
                    _: 'paymentRequestedInfo',
                    shipping_address: selectedCountry && {
                        _: 'postAddress',
                        street_line1: address1InputField.value,
                        street_line2: address2InputField.value,
                        city: cityInputField.value,
                        state: stateInputField.value,
                        // country: countryInputField.value,
                        country_iso2: selectedCountry === null || selectedCountry === void 0 ? void 0 : selectedCountry.iso2,
                        post_code: postcodeInputField.value
                    },
                    name: nameInputField === null || nameInputField === void 0 ? void 0 : nameInputField.value,
                    email: emailInputField === null || emailInputField === void 0 ? void 0 : emailInputField.value,
                    phone: telInputField === null || telInputField === void 0 ? void 0 : telInputField.value
                };
                try {
                    const requestedInfo = yield this.managers.appPaymentsManager.validateRequestedInfo(this.inputInvoice, data, saveCheckboxField === null || saveCheckboxField === void 0 ? void 0 : saveCheckboxField.checked);
                    this.dispatchEvent('finish', {
                        shippingAddress: data,
                        requestedInfo
                    });
                    this.hide();
                }
                catch (err) {
                    const errorMap = {
                        ADDRESS_STREET_LINE1_INVALID: address1InputField,
                        ADDRESS_STREET_LINE2_INVALID: address2InputField,
                        ADDRESS_COUNTRY_INVALID: countryInputField,
                        ADDRESS_CITY_INVALID: cityInputField,
                        ADDRESS_STATE_INVALID: stateInputField,
                        ADDRESS_POSTCODE_INVALID: postcodeInputField,
                        REQ_INFO_NAME_INVALID: nameInputField,
                        REQ_INFO_EMAIL_INVALID: emailInputField,
                        REQ_INFO_PHONE_INVALID: telInputField
                    };
                    const inputField = errorMap[err.type];
                    if (inputField) {
                        inputField.setError();
                        err.handled = true;
                    }
                    throw err;
                }
            })
        });
        this.body.append(this.btnConfirmOnEnter = payButton);
        if (savedInfo) {
            const shippingAddress = savedInfo.shipping_address;
            if (shippingAddress) {
                address1InputField.value = shippingAddress.street_line1;
                address2InputField.value = shippingAddress.street_line2;
                cityInputField.value = shippingAddress.city;
                stateInputField.value = shippingAddress.state;
                countryInputField.selectCountryByIso2(shippingAddress.country_iso2);
                postcodeInputField.value = shippingAddress.post_code;
            }
            savedInfo.name && nameInputField && (nameInputField.value = savedInfo.name);
            savedInfo.email && emailInputField && (emailInputField.value = savedInfo.email);
            savedInfo.phone && telInputField && (telInputField.value = savedInfo.phone);
        }
        const { validate } = handleInputFieldsOnChange([
            address1InputField,
            address2InputField,
            cityInputField,
            stateInputField,
            countryInputField,
            postcodeInputField,
            nameInputField,
            emailInputField,
            telInputField
        ].filter(Boolean), (valid) => {
            payButton.disabled = !valid;
        });
        validate();
        this.show();
        let focusField;
        if (this.focus) {
            const focusMap = {
                name: nameInputField,
                email: emailInputField,
                phone: telInputField
            };
            focusField = focusMap[this.focus];
        }
        else {
            focusField = address1InputField;
        }
        if (focusField) {
            placeCaretAtEnd(focusField.input);
        }
    }
}
