var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import LazyLoadQueue from '@components/lazyLoadQueue';
import SuperStickerRenderer from '@components/emoticonsDropdown/tabs/SuperStickerRenderer';
import { getMiddleware } from '@helpers/middleware';
import wrapStickerAnimation from '@components/wrappers/stickerAnimation';
import getStickerEffectThumb from '@appManagers/utils/stickers/getStickerEffectThumb';
import { STICKER_EFFECT_MULTIPLIER } from '@components/wrappers/sticker';
export default class PremiumStickersCarousel {
    constructor(options) {
        this.initStickersCarousel(options);
    }
    cleanup() {
        this.destroyed = true;
    }
    assignVisibility(topSiblingIndex, bottomSiblingIndex) {
        this.container.children[topSiblingIndex].classList.add('visible');
        this.container.children[this.activeStickerIndex].classList.add('active');
        this.container.children[bottomSiblingIndex].classList.add('visible');
    }
    runStickerAnimation() {
        wrapStickerAnimation({
            doc: this.stickers[this.activeStickerIndex],
            middleware: this.stickersMiddlewareHelper.get(),
            side: 'left',
            size: 200 * STICKER_EFFECT_MULTIPLIER,
            target: this.container.children[this.activeStickerIndex],
            play: true,
            fullThumb: getStickerEffectThumb(this.stickers[this.activeStickerIndex]),
            relativeEffect: true,
            loopEffect: false,
            onUnmount: () => {
                if (this.ignoreUnmount) {
                    this.ignoreUnmount = undefined;
                    return;
                }
                if (!this.destroyed) {
                    this.previousSticker();
                }
            }
        });
    }
    previousSticker() {
        const stickersLength = this.stickers.length;
        this.stickersMiddlewareHelper.clean();
        Array.from(this.container.children).forEach((child) => child.classList.remove('top-sibling', 'active', 'bottom-sibling', 'visible'));
        if ((this.activeStickerIndex - 1) < 0) {
            this.activeStickerIndex = stickersLength - 1;
        }
        else {
            --this.activeStickerIndex;
        }
        const topSiblingIndex = this.activeStickerIndex === 0 ? stickersLength - 1 : this.activeStickerIndex - 1;
        const bottomSiblingIndex = this.activeStickerIndex === (stickersLength - 1) ? 0 : this.activeStickerIndex + 1;
        this.assignVisibility(topSiblingIndex, bottomSiblingIndex);
        this.assignSiblings();
        this.runStickerAnimation();
    }
    nextSticker() {
        const stickersLength = this.stickers.length;
        this.stickersMiddlewareHelper.clean();
        Array.from(this.container.children).forEach((child) => child.classList.remove('top-sibling', 'active', 'bottom-sibling', 'visible'));
        if ((this.activeStickerIndex + 1) === stickersLength) {
            this.activeStickerIndex = 0;
        }
        else {
            ++this.activeStickerIndex;
        }
        const topSiblingIndex = (this.activeStickerIndex - 1) < 0 ? stickersLength - 1 : this.activeStickerIndex - 1;
        const bottomSiblingIndex = this.activeStickerIndex === (stickersLength - 1) ? 0 : this.activeStickerIndex + 1;
        this.assignVisibility(topSiblingIndex, bottomSiblingIndex);
        this.assignSiblings();
        this.runStickerAnimation();
    }
    assignSiblings() {
        const siblingsCount = 3;
        for (let i = -siblingsCount; i <= siblingsCount; ++i) {
            const siblingIndex = (this.activeStickerIndex + i + this.stickers.length) % this.stickers.length;
            const siblingElement = this.container.children[siblingIndex];
            if (i < 0) {
                siblingElement.classList.add('top-sibling');
            }
            else if (i > 0) {
                siblingElement.classList.add('bottom-sibling');
            }
        }
    }
    initStickersCarousel(options) {
        return __awaiter(this, void 0, void 0, function* () {
            options.topSection.classList.add('no-padding');
            const stickers = yield options.managers.appStickersManager.getPromoPremiumStickers();
            this.stickersMiddlewareHelper = getMiddleware();
            this.lazyLoadQueue = new LazyLoadQueue();
            this.superStickerRenderer = new SuperStickerRenderer({
                regularLazyLoadQueue: this.lazyLoadQueue,
                group: 'none',
                managers: options.managers,
                visibleRenderOptions: {
                    withLock: false,
                    width: 200,
                    height: 200
                }
            });
            this.stickers = stickers;
            this.container = document.createElement('div');
            this.container.classList.add('premium-stickers-carousel');
            this.activeStickerIndex = Math.round(this.stickers.length / 2);
            stickers.forEach((sticker, index) => {
                const carouselItem = document.createElement('div');
                carouselItem.classList.add('premium-stickers-carousel-item');
                const element = this.superStickerRenderer.renderSticker(sticker);
                carouselItem.append(element);
                carouselItem.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (index !== this.activeStickerIndex) {
                        this.ignoreUnmount = true;
                        if (carouselItem.classList.contains('bottom-sibling')) {
                            this.nextSticker();
                        }
                        if (carouselItem.classList.contains('top-sibling')) {
                            this.previousSticker();
                        }
                    }
                });
                this.container.append(carouselItem);
            });
            this.assignVisibility(this.activeStickerIndex - 1, this.activeStickerIndex + 1);
            this.assignSiblings();
            this.runStickerAnimation();
            options.topSection.addEventListener('click', (e) => {
                e.stopPropagation();
            });
            options.topSection.append(this.container);
        });
    }
}
