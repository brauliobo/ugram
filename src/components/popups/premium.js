
import PopupElement from '@components/popups/index';
import PromoSlideTab, { getGiftDetails } from '@components/premium/promoSlideTab';
import TransitionSlider from '@components/transition';
import FeatureSlideTab from '@components/premium/featureSlideTab';
import I18n from '@lib/langPack';
import Button from '@components/button';
import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import { PREMIUM_FEATURES } from '@components/premium/featuresConfig';
import Icon from '@components/icon';
import appImManager from '@lib/appImManager';
import rootScope from '@lib/rootScope';
import safeAssign from '@helpers/object/safeAssign';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import PopupGiftLink from '@components/popups/giftLink';
import './premium.scss';
import '@components/popups/giftPremium.scss';
import backend from '@backend';
export default class PopupPremium extends PopupElement {
    constructor(options = {}) {
        super('popup-premium', {
            overlayClosable: true,
            closable: true,
            body: true,
            title: 'Premium.Boarding.Title'
        });
        this.prepareArguments = async (obj) => {
            const [titleLangArgs, subtitleLangArgs] = await Promise.all([
                obj._titleLangArgs,
                obj._subtitleLangArgs
            ].map((c) => c && c(this.managers)));
            return { titleLangArgs, subtitleLangArgs };
        };
        this.selectFeature = async (feature) => {
            this.selectedFeature = this.props.features.find((f) => f.feature === feature);
            await this.featureSlideTab.setCarouselSlide(feature);
            this.updateActionLayout(this.selectedFeature);
        };
        this.updateActionLayout = (feature) => {
            if (!this.actionButtonText) {
                return;
            }
            if (this.props.type === 'gift') {
                const { isOutbound, isUnclaimed } = this.giftDetails;
                if (!isOutbound && isUnclaimed) {
                    this.actionButtonText.compareAndUpdate({
                        key: 'GiftPremiumActivateForFree'
                    });
                }
                return;
            }
            if (this.props.isPremiumActive) {
                return;
            }
            this.actionButtonText.compareAndUpdate({
                key: (feature === null || feature === void 0 ? void 0 : feature.actionTitleLangKey) || 'Premium.Boarding.Subscribe',
                args: [this.wrapCurrency(+this.option.amount / this.option.months)]
            });
            const previousIcon = this.actionButton.querySelector('.tgico');
            const newIcon = (feature === null || feature === void 0 ? void 0 : feature.actionIcon) && Icon(feature.actionIcon, 'row-icon', 'action-button-icon');
            if (!newIcon)
                previousIcon === null || previousIcon === void 0 ? void 0 : previousIcon.remove();
            else if (previousIcon)
                previousIcon === null || previousIcon === void 0 ? void 0 : previousIcon.replaceWith(newIcon);
            else
                this.actionButton.append(newIcon);
        };
        this.close = (callback) => {
            callback && this.addEventListener('closeAfterTimeout', callback);
            this.hide();
        };
        safeAssign(this, options);
        this.initTabs();
    }
    cleanup() {
        super.cleanup();
        this.featureSlideTab.cleanup();
        this.promoSlideTab.tab.remove();
    }
    filterOrder(premiumPromo, order) {
        return (order || []).filter((feature) => {
            const hasFeature = !!PREMIUM_FEATURES[feature];
            if (!hasFeature) {
                console.warn('premium feature is not implemented', feature);
                const videoIndex = premiumPromo.video_sections.indexOf(feature);
                if (videoIndex !== -1) {
                    premiumPromo.video_sections.splice(videoIndex, 1);
                    premiumPromo.videos.splice(videoIndex, 1);
                }
            }
            return hasFeature;
        });
    }
    async createFeatures(premiumPromo, order) {
        
            return Promise.all(order.map(async (feature) => {
                var _a;
                const f = PREMIUM_FEATURES[feature];
                let content = f.content;
                if (content) {
                    content = await Promise.all(content.map(async (c) => {
                        return Object.assign(Object.assign({}, (await this.prepareArguments(c))), c);
                    }));
                }
                const video = premiumPromo.videos[premiumPromo.video_sections.indexOf(feature)];
                const ff = Object.assign(Object.assign(Object.assign(Object.assign({}, (await this.prepareArguments(f))), f), { content }), { video });
                if (video)
                    (_a = ff.videoPosition) !== null && _a !== void 0 ? _a : (ff.videoPosition = 'bottom');
                return ff;
            }));
        
    }
    async initTabs() {
        
            var _a, _b;
            const [premiumPromo, appConfig] = await Promise.all([
                backend.payments.getPremiumPromo(),
                backend.session.getAppConfig()
            ]);
            const order = this.filterOrder(premiumPromo, appConfig.premium_promo_order);
            const isPremiumActive = rootScope.premium;
            this.props = {
                order,
                features: await this.createFeatures(premiumPromo, order),
                premiumPromo,
                managers: this.managers,
                middleware: this.middlewareHelper.get(),
                appConfig,
                isPremiumActive,
                gift: this.gift,
                peerId: this.peerId || ((_a = this.stack) === null || _a === void 0 ? void 0 : _a.peerId),
                emojiStatusId: this.emojiStatusId,
                isOut: this.isOut || ((_b = this.stack) === null || _b === void 0 ? void 0 : _b.isOut),
                type: this.gift ? 'gift' : 'premium',
                stack: this.stack,
                listenerSetter: this.listenerSetter
            };
            this.giftDetails = getGiftDetails(this.props);
            const tabsContainer = this.tabsContainer = document.createElement('div');
            tabsContainer.classList.add('tabs-container', 'premium-tabs');
            this.option = this.props.premiumPromo.period_options[0];
            const shortestOption = this.props.premiumPromo.period_options.slice().sort((a, b) => a.months - b.months)[0];
            this.wrapCurrency = (amount) => paymentsWrapCurrencyAmount(amount, shortestOption.currency, false, true, true);
            const headerBackground = document.createElement('div');
            headerBackground.classList.add('popup-header-background');
            this.header.prepend(headerBackground);
            this.createTransitionSlider();
            this.createActionButton();
            await this.createPromoSlideTab();
            this.createFeatureSlideTab();
            const tabs = [this.promoSlideTab.tab, this.featureSlideTab.tab].filter(Boolean);
            tabs.forEach((tab) => {
                tab.classList.add('tabs-tab', 'premium-tab');
            });
            tabsContainer.append(...tabs);
            this.container.append(...[tabsContainer, this.actionButtonContainer].filter(Boolean));
            if (!this.actionButtonContainer) {
                this.container.classList.add('no-button');
            }
            this.feature && (await this.selectFeature(this.feature));
            this.transition(this.feature ? 1 : 0);
            this.show();
        
    }
    createTransitionSlider() {
        this.transition = TransitionSlider({
            content: this.tabsContainer,
            type: 'navigation',
            transitionTime: 150,
            animateFirst: false,
            onTransitionEnd: (id) => {
                this.selectedTab = id;
                if (id) {
                    this.featureSlideTab.featureCarousel.ready(this.updateActionLayout);
                }
                else {
                    this.updateActionLayout();
                }
            }
        });
    }
    createActionButton() {
        if (this.props.type === 'gift') {
            if (this.giftDetails.isOutbound || !this.giftDetails.isUnclaimed) {
                return;
            }
        }
        this.actionButtonText = new I18n.IntlElement({ key: 'OK' });
        this.actionButtonContainer = document.createElement('div');
        this.actionButtonContainer.classList.add('action-button-container');
        this.actionButton = Button(`btn-primary popup-gift-premium-confirm action-button shimmer`);
        this.actionButton.append(this.actionButtonText.element);
        let callback;
        if (this.props.type === 'gift') {
            callback = () => {
                const gift = this.props.gift;
                PopupGiftLink.applyGiftCode(gift.slug, this.actionButton, this);
            };
        }
        else {
            callback = () => {
                if (this.props.isPremiumActive) {
                    this.hide();
                    return;
                }
                this.buyPremium();
            };
        }
        attachClickEvent(this.actionButton, callback, { listenerSetter: this.listenerSetter, once: true });
        this.actionButtonContainer.append(this.actionButton);
    }
    async createPromoSlideTab() {
        
            this.promoSlideTab = new PromoSlideTab(Object.assign({ container: this.tabsContainer, header: this.header, body: this.body }, this.props));
            this.promoSlideTab.transition = this.transition;
            this.promoSlideTab.selectFeature = this.selectFeature;
            this.promoSlideTab.selectPeriod = (option) => {
                this.option = option;
                this.updateActionLayout();
            };
            this.promoSlideTab.close = this.close;
            await this.promoSlideTab.initPromise;
        
    }
    createFeatureSlideTab() {
        this.featureSlideTab = new FeatureSlideTab(Object.assign({ header: this.header.cloneNode(true), actionButtonContainer: this.actionButtonContainer }, this.props));
        this.featureSlideTab.transition = this.transition;
    }
    buyPremium() {
        this.close(() => {
            appImManager.openUrl(this.option.bot_url);
        });
    }
    static show(...args) {
        PopupElement.createPopup(PopupPremium, ...args);
    }
}
