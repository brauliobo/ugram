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
import { attachClickEvent } from '@helpers/dom/clickEvent';
import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import I18n, { i18n, _i18n } from '@lib/langPack';
import { avatarNew } from '@components/avatarNew';
import Button from '@components/button';
import CheckboxField from '@components/checkboxField';
import Row from '@components/row';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import PopupPayment from '@components/popups/payment';
const className = 'popup-gift-premium';
export default class PopupGiftPremium extends PopupElement {
    constructor(peerId, giftOptions) {
        super(className, { closable: true, overlayClosable: true, body: true, scrollable: true });
        this.peerId = peerId;
        this.giftOptions = giftOptions;
        this.construct();
    }
    construct() {
        return __awaiter(this, void 0, void 0, function* () {
            const { peerId, giftOptions } = this;
            const avatar = avatarNew({
                middleware: this.middlewareHelper.get(),
                size: 100,
                peerId
            });
            avatar.node.classList.add(className + '-avatar');
            const title = document.createElement('span');
            _i18n(title, 'GiftTelegramPremiumTitle');
            title.classList.add(className + '-title');
            const subtitle = i18n('GiftTelegramPremiumDescription', [yield wrapPeerTitle({ peerId })]);
            subtitle.classList.add(className + '-subtitle');
            const shortestOption = this.giftOptions.slice().sort((a, b) => a.months - b.months)[0];
            const wrapCurrency = (amount) => paymentsWrapCurrencyAmount(amount, shortestOption.currency, false, true, true);
            const rows = this.giftOptions.map((giftOption, idx) => {
                let subtitle = i18n('PricePerMonth', [wrapCurrency(+giftOption.amount / giftOption.months)]);
                if (giftOption !== shortestOption) {
                    const span = document.createElement('span');
                    const badge = document.createElement('span');
                    badge.classList.add(className + '-discount');
                    const shortestAmount = +shortestOption.amount * giftOption.months / shortestOption.months;
                    const discount = Math.round((1 - +giftOption.amount / shortestAmount) * 100);
                    badge.textContent = '-' + discount + '%';
                    span.append(badge, subtitle);
                    subtitle = span;
                }
                const isYears = !(giftOption.months % 12);
                const checkboxField = new CheckboxField({
                    checked: idx === 0,
                    round: true,
                    name: 'gift-months',
                    asRadio: true
                });
                const row = new Row({
                    title: i18n(isYears ? 'Years' : 'Months', [isYears ? giftOption.months / 12 : giftOption.months]),
                    checkboxField,
                    clickable: true,
                    subtitle,
                    rightTextContent: wrapCurrency(giftOption.amount)
                });
                row.container.classList.add(className + '-option');
                return row;
            });
            const form = document.createElement('form');
            form.classList.add(className + '-options');
            form.append(...rows.map((row) => row.container));
            const buttonText = new I18n.IntlElement({ key: 'GiftSubscriptionFor', args: [wrapCurrency(giftOptions[0].amount)] });
            const getSelectedOption = () => giftOptions[rows.findIndex((row) => row.checkboxField.checked)];
            this.listenerSetter.add(form)('change', () => {
                buttonText.compareAndUpdate({
                    args: [
                        wrapCurrency(getSelectedOption().amount)
                    ]
                });
            });
            const giftButton = Button(`btn-primary ${className}-confirm shimmer`);
            giftButton.append(buttonText.element);
            attachClickEvent(giftButton, () => __awaiter(this, void 0, void 0, function* () {
                const giftOption = getSelectedOption();
                PopupPayment.create({
                    inputInvoice: {
                        _: 'inputInvoicePremiumGiftCode',
                        option: giftOption,
                        purpose: {
                            _: 'inputStorePaymentPremiumGiftCode',
                            amount: giftOption.amount,
                            currency: giftOption.currency,
                            users: [yield this.managers.appUsersManager.getUserInput(peerId.toUserId())]
                        }
                    }
                });
                this.hide();
            }), { listenerSetter: this.listenerSetter });
            this.scrollable.append(avatar.node, title, subtitle, form, giftButton);
            this.show();
        });
    }
}
