import noop from '@helpers/noop';
import safeAssign from '@helpers/object/safeAssign';
import LottieIcon from '@lib/lottie/lottieIcon';
export class SuperLottieIcon extends LottieIcon {
    constructor(options) {
        super({
            width: options.width,
            height: options.height
        });
        safeAssign(this, options);
        // hook the first call
        /* const originalFunction = this.setState.bind(this);
        this.setState = (partState, colorState) => {
          this.setState = originalFunction;
          this.load(partState, colorState);
          return originalFunction(partState, colorState);
        }; */
    }
    load(partState, colorState) {
        if (this.loaded) {
            return this.loadPromise;
        }
        this.loaded = true;
        this.partState = partState;
        this.colorState = colorState;
        const part = this.getPart(partState);
        const color = colorState !== undefined && this.getColor && this.getColor(colorState);
        const item = part.item;
        item.initFrame = part.endFrame;
        item.color = color;
        const promises = [...this.items.values()].map((item) => item.load());
        return Promise.all(promises).then(noop);
    }
    /**
     * Will redirect setting color state to part callback to synchronize the rendering
     */
    setState(partState, colorState, partCallback) {
        if (!this.loaded)
            this.load(partState, colorState);
        let changedPartState = false, changedColorState = false;
        if (partState !== undefined)
            changedPartState = this.setPartState(partState, colorState, partCallback);
        else if (colorState !== undefined)
            changedColorState = this.setColorState(colorState);
        return changedPartState || changedColorState;
    }
    setPartState(state, colorState, callback) {
        const { partState: prevState } = this;
        if (prevState === state) {
            return colorState !== undefined ? this.setColorState(colorState) : false;
        }
        if (colorState !== undefined) {
            this.setColorState(colorState, false);
        }
        this.partState = state;
        const part = this.getPart(state, prevState);
        part.play(callback);
        return true;
    }
    setColorState(state, renderIfPaused = true) {
        const { colorState: prevState } = this;
        if (prevState === state || !this.getColor) {
            return false;
        }
        this.colorState = state;
        const item = this.getItem();
        const color = this.getColor(state, prevState);
        const invoke = () => {
            item.player.setColor(color, renderIfPaused);
        };
        if (item.player) {
            invoke();
        }
        else {
            item.onLoadForColor = invoke;
        }
        return true;
    }
    destroy() {
        this.items.forEach((item) => {
            item.loadPromise.then(() => {
                item.player.remove();
            });
        });
    }
}
