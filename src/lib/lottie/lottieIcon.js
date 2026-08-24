import liteMode from '@helpers/liteMode';
import noop from '@helpers/noop';
import safeAssign from '@helpers/object/safeAssign';
import lottieLoader from '@lib/lottie/lottieLoader';
export class LottieIconItemPart {
    constructor(item, options) {
        this.item = item;
        safeAssign(this, options);
    }
    play(callback) {
        return this.item.playPart(this, callback);
    }
}
// export type LottieIconItemPart = LottieIconItemPartOptions;
export class LottieIconItem {
    constructor(icon, options) {
        this.icon = icon;
        this.autoplay = false;
        safeAssign(this, options);
        this.parts = this.parts.map((options) => this.createPart(options));
    }
    load() {
        var _a;
        let loadPromise = this.loadPromise;
        if (loadPromise) {
            return loadPromise;
        }
        const { container, canvas, width, height } = this.icon;
        loadPromise = lottieLoader.loadAnimationAsAsset({
            container,
            canvas,
            width,
            height,
            group: 'none',
            loop: false,
            autoplay: (_a = this.autoplay) !== null && _a !== void 0 ? _a : false,
            initFrame: this.initFrame,
            skipFirstFrameRendering: this.initFrame === undefined,
            color: this.color
        }, this.name).then((player) => {
            return lottieLoader.waitForFirstFrame(player);
        }).then((player) => {
            this.player = player;
            if (this.onLoadForColor) {
                this.onLoadForColor();
                this.onLoadForColor = undefined;
            }
            if (this.onLoadForPart) {
                this.onLoadForPart();
                this.onLoadForPart = undefined;
            }
        });
        this.loadPromise = loadPromise;
        this.icon.loadPromises.set(this.name, loadPromise);
        return loadPromise;
    }
    createPart(options) {
        return new LottieIconItemPart(this, options);
    }
    getPart(index) {
        if (index instanceof LottieIconItemPart)
            return index;
        else if (typeof (index) === 'string')
            return this.parts.find((part) => part.name === index);
        else
            return this.parts[index];
    }
    playPart(part, callback) {
        return this.icon.playPart(this, part, callback);
    }
}
export default class LottieIcon {
    constructor(options) {
        safeAssign(this, options);
        if (!this.container)
            this.container = document.createElement('div');
        this.container.classList.add('lottie-icon');
        const { width, height } = this;
        this.container.style.width = width + 'px';
        this.container.style.height = height + 'px';
        const canvas = this.canvas = document.createElement('canvas');
        canvas.classList.add('lottie');
        canvas.width = width;
        canvas.height = height;
        this.items = new Map();
        this.loadPromises = new Map();
    }
    get loadPromise() {
        return Promise.all([...this.loadPromises.values()]).then(noop);
    }
    getItem(name) {
        return !name && this.items.size === 1 ? this.items.values().next().value : this.items.get(name);
    }
    add(options) {
        const item = new LottieIconItem(this, options);
        this.items.set(options.name, item);
        return item;
    }
    playPart(item, index, callback) {
        if (!item.player) {
            item.onLoadForPart = () => {
                this.playPart(item, index, callback);
            };
            return;
        }
        const part = item.getPart(index);
        item.player.playPart({
            from: liteMode.isAvailable('animations') && !this.skipAnimation ? part.startFrame : part.endFrame,
            to: part.endFrame,
            callback
        });
    }
    /* public playToPart(item: LottieIconItem, index: Parameters<LottieIconItem['getPart']>[0], toEnd: boolean) {
      if(!item.player) return;
      const part = item.getPart(index);
      const toFrame = toEnd ? part.endFrame : part.startFrame;
      item.player.playToFrame({
        frame: toFrame
      });
    } */
    static generateEqualParts(length, frameCount) {
        return new Array(length).fill(0).map((_, idx) => {
            const startFrame = idx * frameCount;
            return { startFrame, endFrame: startFrame + frameCount - 1 };
        });
    }
}
