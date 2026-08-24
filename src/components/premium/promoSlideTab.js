var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { i18n } from '@lib/langPack';
import Row from '@components/row';
import { PREMIUM_FEATURES_COLORS } from '@components/premium/featuresConfig';
import Icon from '@components/icon';
import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import CheckboxField from '@components/checkboxField';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import setInnerHTML from '@helpers/dom/setInnerHTML';
import { onMediaCaptionClick } from '@components/mediaViewer';
import { formatMonthsDuration } from '@helpers/date';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import rootScope from '@lib/rootScope';
import { InviteLink } from '@components/sidebarLeft/tabs/inviteLink';
import anchorCallback from '@helpers/dom/anchorCallback';
import PopupGiftLink from '@components/popups/giftLink';
import lastItem from '@helpers/array/lastItem';
import maybe2x from '@helpers/maybe2x';
import wrapSticker from '@components/wrappers/sticker';
import showStickersPopup from '@components/popups/stickers';
export function premiumOptionsForm({ periodOptions, onOption, checked = 0, users = 1, discountInTitle }) {
    const isGiftCode = periodOptions[0]._ === 'premiumGiftCodeOption';
    const shortestOption = periodOptions.slice().sort((a, b) => a.months - b.months)[0];
    const wrapCurrency = (amount) => paymentsWrapCurrencyAmount(amount, shortestOption.currency, false, true, true);
    const keys = isGiftCode ? undefined : {
        12: 'PremiumTierAnnual',
        6: 'PremiumTierSemiannual',
        1: 'PremiumTierMonthly'
    };
    const rows = periodOptions.map((option, idx) => {
        const amountPerUser = +option.amount / (isGiftCode ? option.users : 1);
        let title = keys ? i18n(keys[option.months] || 'Months', [option.months]) : formatMonthsDuration(option.months, false);
        let subtitle;
        if (isGiftCode) {
            subtitle = i18n('Multiplier', [wrapCurrency(amountPerUser), users]);
        }
        else if (option !== shortestOption) {
            subtitle = i18n('PricePerMonth', [wrapCurrency(+option.amount / option.months)]);
        }
        if (option !== shortestOption) {
            const span = document.createElement('span');
            const badge = document.createElement('span');
            badge.classList.add('popup-gift-premium-discount');
            const shortestAmount = +shortestOption.amount * option.months / shortestOption.months;
            const discount = Math.round((1 - +option.amount / shortestAmount) * 100);
            badge.textContent = '-' + discount + '%';
            span.append(badge, discountInTitle ? title : subtitle);
            if (discountInTitle) {
                title = span;
            }
            else {
                subtitle = span;
            }
        }
        const checkboxField = new CheckboxField({
            checked: idx === checked,
            round: true,
            name: 'premium-period',
            asRadio: true
        });
        const row = new Row({
            title,
            checkboxField,
            clickable: true,
            subtitle,
            rightTextContent: wrapCurrency(isGiftCode ? amountPerUser * users : option.amount)
        });
        row.container.classList.add('popup-gift-premium-option');
        return row;
    });
    const form = document.createElement('form');
    form.classList.add('popup-gift-premium-options');
    form.append(...rows.map((row) => row.container));
    const getSelectedOption = () => periodOptions[rows.findIndex((row) => row.checkboxField.checked)];
    form.addEventListener('change', () => {
        onOption(getSelectedOption());
    });
    onOption(getSelectedOption());
    return form;
}
export function getGiftDetails(options) {
    const gift = options.gift;
    if (!gift) {
        return;
    }
    let fromPeerId, toPeerId;
    if (gift._ === 'payments.checkedGiftCode') {
        fromPeerId = getPeerId(gift.from_id) || options.peerId;
    }
    else {
        fromPeerId = options.isOut ? rootScope.myId : options.peerId;
    }
    toPeerId = options.isOut ? options.peerId : rootScope.myId;
    toPeerId || (toPeerId = rootScope.myId);
    const isOutbound = toPeerId !== rootScope.myId;
    const isUnclaimed = gift._ !== 'payments.checkedGiftCode' || !gift.used_date;
    return { fromPeerId, toPeerId, isOutbound, isUnclaimed, gift };
}
export default class PromoSlideTab {
    constructor(options) {
        this.options = options;
        this.onTabScroll = () => {
            const { tab, options } = this;
            const { scrollTop, scrollHeight } = tab;
            options.header.classList.toggle('is-visible', scrollTop > 100);
            options.header.classList.toggle('not-top', scrollTop > 0);
            tab.classList.toggle('not-bottom', (scrollHeight - scrollTop) > tab.offsetHeight);
        };
        this.initPromise = this.initPremiumTab(options);
    }
    initPremiumTab(options) {
        return __awaiter(this, void 0, void 0, function* () {
            const tab = this.tab = document.createElement('div');
            tab.append(options.header, options.body);
            tab.classList.add('premium-promo-tab', 'not-bottom', 'scrollable', 'scrollable-y');
            tab.addEventListener('scroll', this.onTabScroll);
            options.body.append(...(yield Promise.all([
                this.createImageContainer(),
                this.createHeading(),
                options.type === 'premium' && !options.isPremiumActive && this.createOptionsForm(),
                this.createFeaturesContainer()
            ])).filter(Boolean));
            options.container.classList.add('fixed-size');
        });
    }
    createHeading() {
        return __awaiter(this, void 0, void 0, function* () {
            const headingTextContainer = document.createElement('div');
            headingTextContainer.classList.add('popup-premium-heading-text-container');
            const headingTextTitle = document.createElement('div');
            headingTextTitle.classList.add('popup-premium-heading-text-title');
            const headingTextDescription = document.createElement('div');
            headingTextDescription.classList.add('popup-premium-heading-text-description');
            const wrapTitleOptions = { onlyFirstName: true };
            let title, description;
            const giftDetails = getGiftDetails(this.options);
            if (giftDetails) {
                headingTextTitle.classList.add('smaller-text');
                const { fromPeerId, toPeerId, isOutbound, isUnclaimed, gift } = giftDetails;
                const giftText = i18n('GiftDays', [gift.days]);
                if (isOutbound) {
                    title = i18n('GiftModal.Title.You', [
                        yield wrapPeerTitle(Object.assign(Object.assign({}, wrapTitleOptions), { peerId: toPeerId })),
                        giftText
                    ]);
                }
                else {
                    title = i18n(fromPeerId ?
                        'TelegramPremiumUserGiftedPremiumDialogTitleWithPlural' :
                        'TelegramPremiumUserGiftedPremiumDialogTitleWithPluralSomeone', [
                        fromPeerId && (yield wrapPeerTitle(Object.assign(Object.assign({}, wrapTitleOptions), { peerId: fromPeerId }))),
                        giftText
                    ].filter(Boolean));
                }
                if (isOutbound) {
                    description = i18n('TelegramPremiumUserGiftedPremiumOutboundDialogSubtitle', [yield wrapPeerTitle(Object.assign(Object.assign({}, wrapTitleOptions), { peerId: toPeerId }))]);
                }
                else {
                    if (gift._ === 'messageActionGiftPremium') {
                        description = i18n('TelegramPremiumUserGiftedPremiumDialogSubtitle');
                    }
                    else {
                        const url = 'https://t.me/giftcode/' + gift.slug;
                        const inviteLink = new InviteLink({
                            button: false,
                            listenerSetter: this.options.listenerSetter,
                            url
                        });
                        let text;
                        if (!isUnclaimed) {
                            text = i18n('BoostingLinkUsed');
                        }
                        else {
                            text = i18n('GiftCode.ShareReceived', [
                                anchorCallback(() => __awaiter(this, void 0, void 0, function* () {
                                    this.close();
                                    PopupGiftLink.shareGiftLink(url);
                                }))
                            ]);
                        }
                        description = document.createElement('div');
                        description.append(text, inviteLink.container);
                    }
                }
            }
            else if (this.options.peerId && this.options.emojiStatusId) {
                headingTextTitle.classList.add('smaller-text');
                const [peerTitle, doc] = yield Promise.all([
                    wrapPeerTitle({ peerId: this.options.peerId }),
                    rootScope.managers.appEmojiManager.getCustomEmojiDocument(this.options.emojiStatusId)
                ]);
                if (doc.stickerSetInput) {
                    const stickerset = yield rootScope.managers.appStickersManager.getStickerSet(doc.stickerSetInput);
                    title = i18n('TelegramPremiumPeerTitleEmojiStatus', [
                        peerTitle,
                        anchorCallback(() => {
                            showStickersPopup(doc.stickerSetInput, true);
                        }),
                        stickerset.set.title
                    ]);
                }
                else {
                    title = i18n('TelegramPremiumPeerTitleEmojiStatusNoPack', [peerTitle]);
                }
                description = i18n('TelegramPremiumPeerSubtitleEmojiStatus');
            }
            else if (this.options.peerId) {
                headingTextTitle.classList.add('smaller-text');
                title = i18n('TelegramPremiumPeerTitle', [
                    yield wrapPeerTitle({ peerId: this.options.peerId })
                ]);
                description = i18n('TelegramPremiumPeerSubtitle');
            }
            else {
                title = this.options.isPremiumActive ? i18n('TelegramPremiumSubscribedTitle') : i18n('Premium.Boarding.Title');
                description = this.options.isPremiumActive ? i18n('TelegramPremiumSubscribedSubtitle') : i18n('Premium.Boarding.Info');
            }
            headingTextTitle.append(title);
            headingTextDescription.append(description);
            headingTextContainer.append(headingTextTitle, headingTextDescription);
            return headingTextContainer;
        });
    }
    createFeaturesContainer() {
        const featuresContainer = document.createElement('div');
        featuresContainer.classList.add('popup-premium-features-container');
        featuresContainer.append(...[
            ...this.createFeatures(this.options.features, this.options.order),
            this.options.type === 'premium' && this.options.premiumPromo.status_text && this.createStatusText()
        ].filter(Boolean));
        return featuresContainer;
    }
    createImageContainer() {
        return __awaiter(this, void 0, void 0, function* () {
            const premiumImageContainer = document.createElement('div');
            premiumImageContainer.classList.add('popup-premium-header-image-container');
            if (this.options.emojiStatusId) {
                premiumImageContainer.classList.add('is-emoji-status');
                const doc = yield rootScope.managers.appEmojiManager.getCustomEmojiDocument(this.options.emojiStatusId);
                yield wrapSticker({
                    doc,
                    div: premiumImageContainer,
                    play: true,
                    loop: true,
                    group: 'EMOJI-STATUS',
                    middleware: this.options.middleware,
                    width: 100,
                    height: 100
                });
                return premiumImageContainer;
            }
            else {
                const premiumImage = document.createElement('img');
                premiumImage.src = `${maybe2x('assets/img/premium-star')}.png`;
                premiumImage.classList.add('popup-premium-header-image');
                premiumImageContainer.append(premiumImage);
                return premiumImageContainer;
            }
        });
    }
    createStatusText() {
        const statusText = document.createElement('div');
        statusText.classList.add('popup-premium-status-text');
        const wrapped = wrapRichText(this.options.premiumPromo.status_text, { entities: this.options.premiumPromo.status_entities });
        setInnerHTML(statusText, wrapped);
        const onClick = (e) => {
            const callback = onMediaCaptionClick(statusText, e);
            if (!callback) {
                return;
            }
            this.close(() => {
                statusText.removeEventListener('click', onClick, { capture: true });
                callback();
            });
        };
        statusText.addEventListener('click', onClick, { capture: true });
        return statusText;
    }
    createOptionsForm() {
        return premiumOptionsForm({
            periodOptions: this.options.premiumPromo.period_options,
            onOption: (option) => {
                var _a;
                (_a = this.selectPeriod) === null || _a === void 0 ? void 0 : _a.call(this, option);
            }
        });
    }
    createFeatures(features, order) {
        return order.map((type, idx) => {
            var _a;
            const f = features.find((feature) => feature.feature === type);
            const row = new Row({
                titleLangKey: f.titleLangKey,
                titleLangArgs: f.titleLangArgs,
                subtitleLangKey: f.subtitleLangKey,
                subtitleLangArgs: f.subtitleLangArgs,
                clickable: () => __awaiter(this, void 0, void 0, function* () {
                    this.transition(1);
                    yield this.selectFeature(f.feature);
                })
            });
            const media = row.createMedia('small');
            media.classList.add('premium-promo-tab-icon');
            media.append(Icon(f.icon));
            const color = (_a = PREMIUM_FEATURES_COLORS[idx]) !== null && _a !== void 0 ? _a : lastItem(PREMIUM_FEATURES_COLORS);
            media.style.backgroundColor = color;
            if (f.new) {
                const badge = i18n('New');
                badge.classList.add('row-title-badge');
                row.title.append(badge);
                badge.style.backgroundColor = color;
            }
            return row.container;
        });
    }
}
