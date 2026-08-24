import ButtonIcon from '@components/buttonIcon';
import FeaturesCarousel from '@components/premium/featuresCarousel';
import { attachClickEvent } from '@helpers/dom/clickEvent';
export default class FeatureSlideTab {
    constructor(options) {
        this.backBtn = ButtonIcon('left popup-close back-button', { noRipple: true });
        this.initFeaturesTab(options);
    }
    cleanup() {
        var _a;
        (_a = this.featureCarousel) === null || _a === void 0 ? void 0 : _a.cleanup();
    }
    initFeaturesTab(options) {
        const tab = document.createElement('div');
        tab.classList.add('premium-feature-tab');
        options.header.querySelector('.popup-close').replaceWith(this.backBtn);
        tab.append(options.header);
        this.featureCarousel = new FeaturesCarousel(Object.assign(Object.assign({}, options), { header: options.header }));
        tab.append(this.featureCarousel.container, this.featureCarousel.controlsContainer);
        this.tab = tab;
        attachClickEvent(this.backBtn, () => {
            this.featureCarousel.slideIndex = undefined;
            this.transition(0);
        }, { listenerSetter: options.listenerSetter });
    }
    setCarouselSlide(feature) {
        return this.featureCarousel.selectSlide(feature);
    }
}
