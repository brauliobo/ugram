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
import renderImageFromUrl from '@helpers/dom/renderImageFromUrl';
import wrapVideo from '@components/wrappers/video';
import Icon from '@components/icon';
import LimitsFeature from '@components/premium/limitsFeature';
import UpgradedStoriesFeature from '@components/premium/upgradedStoriesFeature';
import PremiumStickersCarousel from '@components/premium/premiumStickersCarousel';
import TransitionSlider from '@components/transition';
import cancelEvent from '@helpers/dom/cancelEvent';
import { attachClickEvent } from '@helpers/dom/clickEvent';
export default class FeaturesCarousel {
    constructor(options) {
        this.scrollListener = (e) => {
            const target = e.target;
            const { scrollTop, scrollHeight } = target;
            target.classList.toggle('top-border', scrollTop > 0);
            target.classList.toggle('bottom-border', (scrollHeight - scrollTop) > target.clientHeight);
        };
        this.middleware = options.middleware;
        this.header = options.header;
        this.managers = options.managers;
        this.premiumPromo = options.premiumPromo;
        this.features = options.features;
        this.container = document.createElement('div');
        this.container.classList.add('carousel-container');
        this.carouselItems = this.features.map((feature) => {
            const container = document.createElement('div');
            container.classList.add('carousel-item', 'tabs-tab');
            if (feature.videoPosition || feature.type === 'premium-stickers') {
                const title = document.createElement('div');
                title.classList.add('carousel-item-content-title');
                const subtitle = document.createElement('div');
                subtitle.classList.add('carousel-item-content-subtitle');
                const bottomSection = document.createElement('div');
                bottomSection.classList.add('carousel-item-content-bottom-section');
                title.append(i18n(feature.titleLangKey, feature.titleLangArgs));
                subtitle.append(i18n(feature.subtitleLangKey, feature.subtitleLangArgs));
                bottomSection.append(title);
                bottomSection.append(subtitle);
                container.append(bottomSection);
            }
            return container;
        });
        this.header.classList.add('absolute');
        this.carouselItemsContainer = document.createElement('div');
        this.carouselItemsContainer.classList.add('carousel-items-container', 'tabs-container');
        this.selectTab = TransitionSlider({
            content: this.carouselItemsContainer,
            type: 'premiumTabs',
            transitionTime: 250,
            animateFirst: false
        });
        this.carouselItemsContainer.append(...this.carouselItems);
        this.container.append(this.carouselItemsContainer);
        this.features.forEach((feature, index) => {
            let slideTopSectionContainer = this.carouselItems[index].querySelector('.carousel-item-content-top-section');
            if (!slideTopSectionContainer) {
                slideTopSectionContainer = document.createElement('div');
                slideTopSectionContainer.classList.add('carousel-item-content-top-section');
                this.carouselItems[index].prepend(slideTopSectionContainer);
            }
            if (feature.videoPosition) {
                this.downloadVideo(index);
                let frame = slideTopSectionContainer.querySelector('.device-frame');
                if (!frame) {
                    const img = document.createElement('img');
                    img.classList.add('device-frame-image');
                    frame = document.createElement('div');
                    frame.classList.add('device-frame');
                    frame.append(img);
                    renderImageFromUrl(img, 'assets/img/android-device.svg');
                    frame.classList.toggle('bottom', feature.videoPosition !== 'top');
                    slideTopSectionContainer.append(frame);
                }
            }
        });
        this.initCarouselControls(options);
    }
    cleanup() {
        var _a;
        (_a = this.premiumStickersCarousel) === null || _a === void 0 ? void 0 : _a.cleanup();
    }
    ready(outerLayoutUpdater) {
        this.outerLayoutUpdater = outerLayoutUpdater;
    }
    buildSlide(featureIndex) {
        return __awaiter(this, void 0, void 0, function* () {
            const feature = this.features[featureIndex];
            const slideTopSectionContainer = this.carouselItems[featureIndex].querySelector('.carousel-item-content-top-section');
            slideTopSectionContainer.removeEventListener('scroll', this.scrollListener);
            slideTopSectionContainer.removeAttribute('style');
            if (feature.videoPosition) {
                yield this.appendVideo(featureIndex, this.carouselItems[featureIndex].querySelector('.device-frame'));
            }
            else {
                if (feature.type !== 'premium-stickers') {
                    slideTopSectionContainer.addEventListener('scroll', this.scrollListener);
                }
                switch (feature.type) {
                    case 'limits': {
                        const hasLimits = !!slideTopSectionContainer.querySelector('.limits-list');
                        if (!hasLimits) {
                            const limitsFeature = new LimitsFeature();
                            const promise = limitsFeature.construct({ limits: feature.content, managers: this.managers });
                            const limits = limitsFeature.limits;
                            slideTopSectionContainer.append(limits);
                            slideTopSectionContainer.classList.add('scrollable', 'scrollable-y', 'no-scrollbar', 'bottom-border', 'top-margin');
                            yield promise;
                        }
                        break;
                    }
                    case 'upgraded-stories': {
                        const hasStories = !!slideTopSectionContainer.querySelector('.story-features-list');
                        if (!hasStories) {
                            const stories = new UpgradedStoriesFeature({
                                middleware: this.middleware,
                                features: feature.content,
                                premiumPromo: this.premiumPromo
                            });
                            const aboveTopSection = document.createElement('div');
                            aboveTopSection.classList.add('above-top-section');
                            aboveTopSection.prepend(stories.avatar.node);
                            const title = i18n(feature.titleLangKey);
                            title.classList.add('above-top-section-title');
                            aboveTopSection.append(title);
                            this.carouselItems[featureIndex].prepend(aboveTopSection);
                            this.carouselItems[featureIndex].classList.add('upgraded-stories');
                            slideTopSectionContainer.append(stories.features);
                        }
                        slideTopSectionContainer.style.position = 'relative';
                        slideTopSectionContainer.classList.add('scrollable', 'scrollable-y', 'no-scrollbar', 'bottom-border');
                        break;
                    }
                    case 'premium-stickers': {
                        const hasStickers = !!slideTopSectionContainer.querySelector('.premium-stickers-carousel');
                        if (!hasStickers) {
                            this.premiumStickersCarousel = new PremiumStickersCarousel({
                                topSection: slideTopSectionContainer,
                                managers: this.managers
                            });
                        }
                        break;
                    }
                }
            }
        });
    }
    processSlideContent(featureIndex) {
        return __awaiter(this, void 0, void 0, function* () {
            let headerText = this.header.querySelector('.popup-title');
            const backButton = this.header.querySelector('.back-button');
            const hasHeader = !!this.features[featureIndex].headerLangKey;
            if (hasHeader) {
                headerText.remove();
                headerText = document.createElement('div');
                headerText.classList.add('popup-title');
                headerText.append(i18n(this.features[featureIndex].headerLangKey));
                this.header.append(headerText);
            }
            this.header.classList.toggle('is-visible', !!hasHeader);
            if (!hasHeader) {
                this.header.classList.remove('not-top');
            }
            if (this.features[featureIndex].videoPosition || this.features[featureIndex].type === 'premium-stickers') {
                backButton.style.color = '#ffffff';
                this.carouselItems[featureIndex].classList.remove('feature-background');
                this.carouselItemsContainer.classList.remove('full');
            }
            else {
                backButton.style.color = 'var(--secondary-text-color)';
                this.carouselItems[featureIndex].classList.add('feature-background');
                this.carouselItemsContainer.classList.add('full');
            }
            yield this.buildSlide(featureIndex);
        });
    }
    selectSlide(type) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            this.selectedFeature = type;
            const featureIndex = this.features.findIndex((f) => f.feature === type);
            yield this.processSlideContent(featureIndex);
            const prevIndex = this.slideIndex;
            this.slideIndex = featureIndex;
            (_a = this.outerLayoutUpdater) === null || _a === void 0 ? void 0 : _a.call(this, this.features.find((feature) => feature.feature === type));
            this.dots(type, featureIndex);
            this.selectTab(featureIndex, prevIndex !== undefined);
        });
    }
    dots(type, featureIndex) {
        const dots = this.dotsContainer.querySelectorAll('.popup-premium-controls-dot');
        dots.forEach((node) => {
            node.classList.remove('active');
            node.style.transform = '';
        });
        const featureDotEl = this.dotsContainer.querySelector(`[data-feature=${type}]`);
        featureDotEl === null || featureDotEl === void 0 ? void 0 : featureDotEl.classList.add('active');
        const startFrom = (featureIndex / 2 - 1) < 1 ? 0 : Math.ceil(featureIndex / 2);
        const length = this.features.length;
        const lastIndex = length - 1;
        const maxSteps = Math.ceil(length / 2) - 1;
        if (startFrom < 1) {
            const n = dots[lastIndex - maxSteps + startFrom];
            dots[lastIndex - maxSteps + startFrom - 1].style.transform = 'scale(.75)';
            n && (n.style.transform = 'scale(.5)');
        }
        else if (startFrom >= 1 && startFrom < maxSteps) {
            const n = dots[lastIndex - maxSteps + startFrom];
            dots[startFrom + 1].style.transform = 'scale(.75)';
            dots[startFrom].style.transform = 'scale(.5)';
            dots[lastIndex - maxSteps + startFrom - 1].style.transform = 'scale(.75)';
            n && (n.style.transform = 'scale(.5)');
        }
        else {
            dots[startFrom + 1].style.transform = 'scale(.75)';
            dots[startFrom].style.transform = 'scale(.5)';
        }
        this.dotsContainer.style.setProperty('--amount', '' + length);
        this.dotsContainer.style.setProperty('--start', '' + startFrom);
    }
    initCarouselControls(options) {
        this.controlsContainer = document.createElement('div');
        this.controlsContainer.classList.add('popup-premium-controls');
        this.dotsContainer = document.createElement('div');
        this.dotsContainer.classList.add('popup-premium-controls-dots');
        this.controlsContainer.append(this.dotsContainer);
        this.features.forEach((f, i) => this.dotsContainer.append(this.createFeatureDot(options, f.feature, i)));
        attachClickEvent(this.dotsContainer, (e) => {
            e.stopPropagation();
        }, { listenerSetter: options.listenerSetter });
        attachClickEvent(this.container, (e) => {
            const rect = this.container.getBoundingClientRect();
            const selectedFeatureIndex = this.features.findIndex((f) => f.feature === this.selectedFeature);
            const add = (rect.left + rect.width / 2) < e.clientX ? 1 : -1;
            const feature = this.features[selectedFeatureIndex + add];
            feature && this.selectSlide(feature.feature);
        }, { listenerSetter: options.listenerSetter });
    }
    createFeatureDot(options, feature, index) {
        const dot = document.createElement('div');
        dot.classList.add('popup-premium-controls-dot');
        if (feature === this.selectedFeature) {
            dot.classList.add('active');
        }
        dot.dataset.feature = feature;
        attachClickEvent(dot, (e) => {
            cancelEvent(e);
            if (feature !== this.selectedFeature) {
                this.selectSlide(feature);
            }
        }, { listenerSetter: options.listenerSetter });
        return dot;
    }
    downloadVideo(featureIndex_1, deviceFrame_1) {
        return __awaiter(this, arguments, void 0, function* (featureIndex, deviceFrame, mount = false) {
            const doc = this.features[featureIndex].video;
            if (!doc) {
                return {
                    video: undefined,
                    loadPromise: new Promise(() => { })
                };
            }
            const wrappedVideo = yield wrapVideo(Object.assign({ doc: doc, withoutPreloader: true, noInfo: true, noPlayButton: true, middleware: this.middleware }, (mount && { container: deviceFrame })));
            return this.features[featureIndex].wrappedVideo = wrappedVideo;
        });
    }
    appendVideo(featureIndex, deviceFrame) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b;
            if (this.features[featureIndex].builded) {
                return;
            }
            this.features[featureIndex].builded = true;
            let shimmer, premiumIcon;
            let wrappedVideo = this.features[featureIndex].wrappedVideo;
            if (!(wrappedVideo === null || wrappedVideo === void 0 ? void 0 : wrappedVideo.loaded)) {
                shimmer = document.createElement('div');
                shimmer.classList.add('shimmer');
                premiumIcon = Icon('star', 'device-frame-preload-icon');
                deviceFrame.append(...[(_b = (_a = wrappedVideo === null || wrappedVideo === void 0 ? void 0 : wrappedVideo.thumb) === null || _a === void 0 ? void 0 : _a.images) === null || _b === void 0 ? void 0 : _b.thumb, shimmer, premiumIcon].filter(Boolean));
            }
            if (wrappedVideo) {
                deviceFrame.append(this.features[featureIndex].wrappedVideo.video);
            }
            else {
                wrappedVideo = yield this.downloadVideo(featureIndex, deviceFrame, true);
                wrappedVideo.loadPromise.then(() => {
                    wrappedVideo.loaded = true;
                });
            }
            if (shimmer) {
                wrappedVideo.loadPromise.then(() => {
                    shimmer.remove();
                    premiumIcon.remove();
                });
            }
        });
    }
}
