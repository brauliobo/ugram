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
import cardFormattingPatterns from '@helpers/cards/cardFormattingPatterns';
import { detectUnifiedCardBrand } from '@helpers/cards/cardBrands';
import formatInputValueByPattern from '@helpers/cards/formatInputValueByPattern';
import { validateAnyIncomplete, validateCardExpiry, validateCardNumber } from '@helpers/cards/validateCard';
import placeCaretAtEnd from '@helpers/dom/placeCaretAtEnd';
import { renderImageFromUrlPromise } from '@helpers/dom/renderImageFromUrl';
import noop from '@helpers/noop';
import CheckboxField from '@components/checkboxField';
import confirmationPopup from '@components/confirmationPopup';
import CountryInputField from '@components/countryInputField';
import InputField, { InputState } from '@components/inputField';
import Row from '@components/row';
import { getPaymentBrandIconPath, PaymentButton } from '@components/popups/payment';
import { createVerificationIframe } from '@components/popups/paymentVerification';
import { PasswordInputHelpers } from '@components/passwordInputField';
import SettingSection from '@components/settingSection';
import { formatPhoneNumber } from '@helpers/formatPhoneNumber';
export class InputFieldCorrected extends InputField {
    constructor(options) {
        super(options);
        this.options = options;
        this.onKeyDown = (e) => {
            var _a, _b;
            this.lastKeyDown = e.key;
            (_b = (_a = this.options).onKeyDown) === null || _b === void 0 ? void 0 : _b.call(_a, e);
        };
        this.onInput = () => {
            var _a, _b;
            const value = this.value;
            const deleting = this.lastKeyDown === 'Backspace' && (((this.lastTransformed && this.lastTransformed.value.length) || 0) - value.length) === 1;
            const result = this.lastTransformed = formatInputValueByPattern({
                value: value,
                getPattern: this.options.formatMethod,
                deleting,
                input: this.input
            });
            const transformedValue = result.value;
            if (transformedValue !== value) {
                this.setValueSilently(transformedValue);
                if (result.selection) {
                    this.input.selectionStart = result.selection.selectionStart;
                    this.input.selectionEnd = result.selection.selectionEnd;
                }
            }
            this.validateNew(transformedValue, { ignoreIncomplete: true /* !result.meta.autocorrectComplete */ });
            (_b = (_a = this.options).onChange) === null || _b === void 0 ? void 0 : _b.call(_a, result);
        };
        this.onBlur = () => {
            var _a;
            const value = (_a = this.lastTransformed) === null || _a === void 0 ? void 0 : _a.value;
            if (value) {
                this.validateNew(value);
            }
        };
        this.validate = () => {
            return this.validateNew();
        };
        // const handleIncomplete = (t?: any) => {
        //   if(
        //     (!lastTransformed.value && t) ||
        //     lastTransformed.meta.autocorrectComplete ||
        //     lastTransformed.meta.error ||
        //     optional
        //   ) {
        //     return;
        //   }
        // };
        this.input.addEventListener('keydown', this.onKeyDown);
        this.input.addEventListener('input', this.onInput);
        this.input.addEventListener('blur', this.onBlur);
    }
    update() {
        this.onInput();
    }
    validateNew(value, t, justReturn) {
        var _a, _b, _c, _d, _e;
        if (value === void 0) { value = (_b = (_a = this.lastTransformed) === null || _a === void 0 ? void 0 : _a.value) !== null && _b !== void 0 ? _b : ''; }
        if (t === void 0) { t = {}; }
        let result;
        if (this.options.validateMethod) {
            result = (_d = (_c = this.options).validateMethod) === null || _d === void 0 ? void 0 : _d.call(_c, value, t);
        }
        else {
            result = validateAnyIncomplete(this.lastTransformed, value, t);
        }
        if (result === null || result === void 0 ? void 0 : result.code) {
            const langPackKey = (_e = this.options.errorKeys) === null || _e === void 0 ? void 0 : _e[result.code];
            !justReturn && this.setState(InputState.Error, langPackKey);
            return false;
        }
        !justReturn && this.setState(InputState.Neutral);
        return true;
    }
}
export function handleInputFieldsOnChange(inputFields, _onChange) {
    const onChange = () => {
        const valid = inputFields.every((inputField) => {
            return 'validateNew' in inputField ? inputField.validateNew(undefined, undefined, true) : inputField.isValid();
        });
        _onChange(valid);
    };
    inputFields.forEach((inputField) => {
        if (inputField instanceof InputFieldCorrected) {
            const original = inputField.options.onChange;
            inputField.options.onChange = (...args) => {
                // @ts-ignore
                original === null || original === void 0 ? void 0 : original(...args);
                onChange();
            };
            if ('update' in inputField) {
                inputField.update();
            }
        }
        else {
            inputField.input.addEventListener('input', onChange);
        }
    });
    return { validate: onChange };
}
export function createCountryZipFields(country, zip) {
    let countryInputField, postcodeInputField;
    if (country || zip) {
        if (country)
            countryInputField = new CountryInputField({
                noPhoneCodes: true,
                onCountryChange: () => {
                    postcodeInputField === null || postcodeInputField === void 0 ? void 0 : postcodeInputField.update();
                },
                required: true,
                autocomplete: 'country'
            });
        if (zip)
            postcodeInputField = new InputFieldCorrected({
                label: 'PaymentShippingZipPlaceholder',
                plainText: true,
                inputMode: 'numeric',
                autocomplete: 'postal-code',
                formatMethod: ( /* ...args */) => {
                    const { country } = countryInputField.getSelected();
                    const iso2 = country === null || country === void 0 ? void 0 : country.iso2;
                    return cardFormattingPatterns.postalCodeFromCountry(iso2 && iso2.toUpperCase());
                }
            });
    }
    return { countryInputField, postcodeInputField };
}
const SUPPORTED_NATIVE_PROVIDERS = new Set(['stripe', 'smartglocal']);
export default class PopupPaymentCard extends PopupElement {
    constructor(paymentForm, user, savedCard, method) {
        super('popup-payment popup-payment-card', {
            closable: true,
            overlayClosable: true,
            body: true,
            scrollable: SUPPORTED_NATIVE_PROVIDERS.has(paymentForm.native_provider),
            title: 'PaymentCardInfo'
        });
        this.paymentForm = paymentForm;
        this.user = user;
        this.savedCard = savedCard;
        this.method = method;
        if (SUPPORTED_NATIVE_PROVIDERS.has(paymentForm.native_provider) && !method) {
            this.d();
        }
        else {
            const telegramWebView = this.telegramWebView = createVerificationIframe({
                url: (method === null || method === void 0 ? void 0 : method.url) || paymentForm.url
            });
            telegramWebView.addEventListener('payment_form_submit', (data) => {
                const cardOut = { title: data.title, save: false };
                this.dispatchEvent('finish', {
                    token: data.credentials,
                    card: cardOut
                });
                this.hide();
                if (!method && paymentForm.pFlags.can_save_credentials) {
                    confirmationPopup({
                        titleLangKey: 'PaymentCardSavePaymentInformation',
                        descriptionLangKey: 'PaymentCardSavePaymentInformationInfoLine1',
                        button: {
                            langKey: 'Save'
                        }
                    }).then(() => {
                        cardOut.save = true;
                    }, noop);
                }
            });
            // putPreloader(this.body, true);
            this.body.append(telegramWebView.iframe);
            this.show();
            telegramWebView.onMount();
        }
    }
    destroy() {
        var _a;
        (_a = this.telegramWebView) === null || _a === void 0 ? void 0 : _a.destroy();
        return super.destroy();
    }
    d() {
        const savedCard = this.savedCard;
        const cardSection = new SettingSection({ name: 'PaymentInfo.Card.Title', noDelimiter: true, noShadow: true });
        const nativeParams = JSON.parse(this.paymentForm.native_params.data);
        let lastBrand, brandIconTempId = 0, lastBrandImg;
        const setBrandIcon = (brand) => {
            if (lastBrand === brand) {
                return;
            }
            const tempId = ++brandIconTempId;
            lastBrand = brand;
            const path = getPaymentBrandIconPath(brand);
            if (!path) {
                if (lastBrandImg) {
                    lastBrandImg.remove();
                    lastBrandImg = undefined;
                }
                return;
            }
            const img = new Image();
            img.classList.add('input-field-icon');
            renderImageFromUrlPromise(img, path, false).then(() => {
                if (brandIconTempId !== tempId) {
                    return;
                }
                if (lastBrandImg) {
                    lastBrandImg.replaceWith(img);
                }
                else {
                    cardInputField.container.append(img);
                }
                lastBrandImg = img;
            });
        };
        const cardInputField = new InputFieldCorrected({
            label: 'PaymentCardNumber',
            plainText: true,
            inputMode: 'numeric',
            autocomplete: 'cc-number',
            formatMethod: cardFormattingPatterns.cardNumber,
            validateMethod: validateCardNumber,
            errorKeys: {
                invalid: 'PaymentCard.Error.Invalid',
                incomplete: 'PaymentCard.Error.Incomplete'
            },
            onChange: (transformed) => {
                setBrandIcon(detectUnifiedCardBrand(transformed.value));
                cvcInputField.update(); // format cvc
            }
        });
        let nameInputField;
        if (nativeParams.need_cardholder_name)
            nameInputField = new InputField({
                label: 'Checkout.NewCard.CardholderNamePlaceholder',
                maxLength: 255,
                required: true,
                autocomplete: 'cc-name'
            });
        const formatted = formatPhoneNumber(this.user.phone);
        const expireInputField = new InputFieldCorrected({
            label: 'SecureId.Identity.Placeholder.ExpiryDate',
            plainText: true,
            inputMode: 'numeric',
            autocomplete: 'cc-exp',
            formatMethod: cardFormattingPatterns.cardExpiry,
            validateMethod: formatted.country.iso2 === 'RU' ? (str, options) => {
                return validateCardExpiry(str, Object.assign(Object.assign({}, (options || {})), { date: new Date(2022, 0, 1) }));
            } : validateCardExpiry
        });
        // handle autocomplete: 01/2345 -> 01/45
        expireInputField.input.addEventListener('input', () => {
            let value = expireInputField.value;
            if (value.length < 5) {
                return;
            }
            const splitted = value.split('/');
            if (splitted[1].length !== 4) {
                return;
            }
            value = [splitted[0], splitted[1].slice(2)].join('/');
            expireInputField.setValueSilently(value);
        }, { capture: true });
        const cvcInputField = new InputFieldCorrected({
            labelText: 'CVC',
            plainText: true,
            inputMode: 'numeric',
            autocomplete: 'cc-csc',
            name: 'cvc',
            formatMethod: () => cardFormattingPatterns.cardCvc(cardInputField.value)
            // validateMethod: (...args) => _5AH3.a.cardCvc(cardInputField.value)(...args)
        });
        const passwordHelpers = new PasswordInputHelpers(cvcInputField.container, cvcInputField.input);
        const switchFocusOrder = [
            cardInputField,
            expireInputField,
            cvcInputField,
            nameInputField
        ].filter(Boolean);
        switchFocusOrder.forEach((inputField) => {
            const onKeyDown = (e) => {
                if (!inputField.value && e.key === 'Backspace') {
                    const previousInputField = switchFocusOrder[switchFocusOrder.indexOf(inputField) - 1];
                    if (previousInputField) {
                        // previousInputField.value = previousInputField.value.slice(0, -1);
                        placeCaretAtEnd(previousInputField.input, true);
                    }
                }
            };
            if (inputField instanceof InputFieldCorrected) {
                inputField.options.onKeyDown = onKeyDown;
                const original = inputField.options.onChange;
                inputField.options.onChange = (transformed) => {
                    original === null || original === void 0 ? void 0 : original(transformed);
                    if (inputField.input.ownerDocument.activeElement === inputField.input && transformed.meta.autocorrectComplete) {
                        for (let i = switchFocusOrder.indexOf(inputField), length = switchFocusOrder.length; i < length; ++i) {
                            const nextInputField = switchFocusOrder[i];
                            if (nextInputField instanceof InputFieldCorrected ?
                                !nextInputField.validateNew(undefined, undefined, true) :
                                !nextInputField.value) {
                                placeCaretAtEnd(nextInputField.input, true);
                                break;
                            }
                        }
                    }
                };
            }
            else {
                inputField.input.addEventListener('keydown', onKeyDown);
            }
        });
        const inputFieldsRow = document.createElement('div');
        inputFieldsRow.classList.add('input-fields-row');
        inputFieldsRow.append(expireInputField.container, cvcInputField.container);
        const form = document.createElement('form');
        form.append(...[
            cardInputField.container,
            inputFieldsRow,
            nameInputField === null || nameInputField === void 0 ? void 0 : nameInputField.container
        ].filter(Boolean));
        cardSection.content.append(form);
        let billingSection;
        // let saveCheckboxField: CheckboxField;
        const { countryInputField, postcodeInputField } = createCountryZipFields(nativeParams.need_country, nativeParams.need_zip);
        if (nativeParams.need_country || nativeParams.need_zip) {
            billingSection = new SettingSection({ name: 'PaymentInfo.Billing.Title', noDelimiter: true, noShadow: true });
            // const inputFieldsRow2 = inputFieldsRow.cloneNode() as HTMLElement;
            // inputFieldsRow2.append(countryInputField.container, postcodeInputField.container);
            // billingSection.content.append(inputFieldsRow2);
            billingSection.content.append(...[countryInputField, postcodeInputField].filter(Boolean).map((i) => i.container));
        }
        const canSave = !!this.paymentForm.pFlags.can_save_credentials;
        const saveCheckboxField = new CheckboxField({
            text: 'PaymentCardSavePaymentInformation',
            checked: !!canSave
        });
        const saveRow = new Row({
            checkboxField: saveCheckboxField,
            subtitleLangKey: canSave ? 'PaymentCardSavePaymentInformationInfoLine1' : 'Checkout.2FA.Text'
        });
        if (!canSave) {
            saveRow.container.classList.add('is-disabled');
        }
        (billingSection || cardSection).content.append(saveRow.container);
        this.scrollable.append(...[cardSection, billingSection].filter(Boolean).map((s) => s.container));
        const payButton = PaymentButton({
            key: 'PaymentInfo.Done',
            onClick: () => __awaiter(this, void 0, void 0, function* () {
                const data = {
                    cardNumber: cardInputField.value,
                    expiryFull: expireInputField.value,
                    expiryMonth: expireInputField.value.split('/')[0],
                    expiryYear: expireInputField.value.split('/')[1],
                    cvc: cvcInputField.value,
                    cardholderName: nameInputField === null || nameInputField === void 0 ? void 0 : nameInputField.value,
                    country: countryInputField === null || countryInputField === void 0 ? void 0 : countryInputField.value,
                    zip: postcodeInputField === null || postcodeInputField === void 0 ? void 0 : postcodeInputField.value,
                    save: saveCheckboxField === null || saveCheckboxField === void 0 ? void 0 : saveCheckboxField.checked
                };
                const nativeProvider = this.paymentForm.native_provider;
                let out;
                if (nativeProvider === 'stripe') {
                    const url = new URL('https://api.stripe.com/v1/tokens');
                    url.search = new URLSearchParams({
                        'card[number]': data.cardNumber,
                        'card[exp_month]': data.expiryMonth,
                        'card[exp_year]': data.expiryYear,
                        'card[cvc]': data.cvc,
                        'card[address_zip]': data.zip,
                        'card[address_country]': data.country,
                        'card[name]': data.cardholderName
                    }).toString();
                    const response = yield fetch(url.toString(), {
                        method: 'POST',
                        credentials: 'same-origin',
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded',
                            'Authorization': `Bearer ${nativeParams.publishable_key}`
                        }
                    });
                    out = yield response.json();
                }
                else if (nativeProvider === 'smartglocal') {
                    const params = {
                        card: {
                            number: data.cardNumber.replace(/[^\d]+/g, ''),
                            expiration_month: data.expiryMonth,
                            expiration_year: data.expiryYear,
                            security_code: data.cvc.replace(/[^\d]+/g, '')
                        }
                    };
                    let url = /* DEBUG_PAYMENT_SMART_GLOCAL */ false ?
                        'https://tgb-playground.smart-glocal.com/cds/v1/tokenize/card' :
                        'https://tgb.smart-glocal.com/cds/v1/tokenize/card';
                    const nativeTokenizeUrl = nativeParams.tokenize_url;
                    if (typeof (nativeTokenizeUrl) === 'string' &&
                        nativeTokenizeUrl.startsWith('https://') &&
                        nativeTokenizeUrl.endsWith('.smart-glocal.com/cds/v1/tokenize/card')) {
                        url = nativeTokenizeUrl;
                    }
                    const response = yield fetch(url, {
                        method: 'POST',
                        headers: {
                            'Accept': 'application/json',
                            'Content-Type': 'application/json',
                            'X-PUBLIC-TOKEN': nativeParams.public_token
                        },
                        body: JSON.stringify(params)
                    });
                    const json = yield response.json();
                    out = { type: 'card', token: json.data.token };
                }
                this.dispatchEvent('finish', { token: out, card: data });
                this.hide();
            })
        });
        const inputFields = [
            cardInputField,
            nameInputField,
            expireInputField,
            cvcInputField,
            countryInputField,
            postcodeInputField
        ].filter(Boolean);
        handleInputFieldsOnChange(inputFields, (valid) => {
            payButton.disabled = !valid;
            // payButton.classList.toggle('btn-disabled', !valid);
        });
        if (savedCard) {
            cardInputField.value = savedCard.cardNumber;
            expireInputField.value = savedCard.expiryFull;
            cvcInputField.value = savedCard.cvc;
            nameInputField && (nameInputField.value = savedCard.cardholderName);
            countryInputField && (countryInputField.value = savedCard.country);
            postcodeInputField && (postcodeInputField.value = savedCard.zip);
        }
        this.body.append(this.btnConfirmOnEnter = payButton);
        this.show();
        if (!cardInputField.validateNew(undefined, undefined, true)) {
            placeCaretAtEnd(cardInputField.input);
        }
    }
}
