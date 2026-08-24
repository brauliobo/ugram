import customProperties from '@helpers/dom/customProperties';
import clamp from '@helpers/number/clamp';
export default class Shimmer {
    constructor() {
        this.font = '30pt Helvetica';
        this.currTime = Date.now();
        this.diffTime = 0;
        this.spread = 0;
        this.paused = false;
        this.pausedTime = 0;
        this.pauseInterval = 850;
        this.lightSource = 0;
        this.inc = 0.032;
        this.lightSpread = 0.55;
        this.animations = ['slide', 'slide', 'slide', 'slide'];
        this.currentAnimationIndex = 0;
    }
    keepTime() {
        this.diffTime = Date.now() - this.currTime;
        this.currTime = Date.now();
    }
    cycleAnimation() {
        ++this.currentAnimationIndex;
        if (this.currentAnimationIndex >= this.animations.length) {
            this.currentAnimationIndex = 0;
        }
    }
    animate() {
        const currentAnimation = this.animations[this.currentAnimationIndex];
        if (currentAnimation === 'glow') {
            return this.animateGlow(); // return glow style
        }
        else if (currentAnimation === 'slide') {
            return this.animateSlide(); // return slide gradient
        }
        else {
            console.log('unknown animation type: ' + String(currentAnimation));
        }
    }
    animateGlow() {
        var glowEnd = 255, rgbStart = 68, r = rgbStart, g = r, b = r, increment = 10, interval = 800;
        return () => {
            var smartInc = increment * (this.diffTime / (1000 / 60));
            if (this.paused) {
                if ((Date.now() - this.pausedTime) > interval) {
                    r = rgbStart;
                    this.cycleAnimation();
                    this.paused = false;
                }
            }
            else {
                r = parseInt('' + (r + smartInc));
                if (r >= glowEnd) {
                    this.paused = true;
                    this.pausedTime = Date.now();
                }
            }
            return 'rgb(' + r + ',' + r + ',' + r + ')';
        };
    }
    animateSlide() {
        var gradient = this.ctx.createLinearGradient(0, 0, this.canvas.width, 0), smartInc = this.inc * (this.diffTime / (1000 / 60)), lightLeft, lightRight, lightCenter;
        if (this.paused) {
            if ((Date.now() - this.pausedTime) > this.pauseInterval) {
                this.lightSource = -0.6;
                this.cycleAnimation();
                this.paused = false;
                return this.animateSlide();
            }
        }
        else {
            this.lightSource += smartInc;
            if (this.lightSource > (1 + this.lightSpread)) {
                this.paused = true;
                this.pausedTime = Date.now();
            }
        }
        // lighting positions:
        lightCenter = clamp(this.lightSource, 0, 1);
        lightLeft = clamp(this.lightSource - this.lightSpread, 0, 1);
        lightRight = clamp(this.lightSource + this.lightSpread, 0, 1);
        const backgroundColor = customProperties.getProperty('background-color', this.night);
        const shimmerColor = customProperties.getProperty('surface-color', this.night);
        gradient.addColorStop(lightLeft, backgroundColor);
        gradient.addColorStop(lightCenter, shimmerColor);
        gradient.addColorStop(lightRight, backgroundColor);
        return gradient;
    }
    settings(dict = {}) {
        var _a, _b, _c, _d, _e, _f;
        this.canvas = (_a = dict.canvas) !== null && _a !== void 0 ? _a : document.createElement('canvas');
        this.ctx = this.canvas.getContext('2d');
        this.font = (_b = dict.font) !== null && _b !== void 0 ? _b : this.font;
        this.lightSpread = (_c = dict.lightSpread) !== null && _c !== void 0 ? _c : this.lightSpread;
        this.inc = (_d = dict.inc) !== null && _d !== void 0 ? _d : this.inc;
        this.animations = (_e = dict.animations) !== null && _e !== void 0 ? _e : this.animations;
        this.text = (_f = dict.text) !== null && _f !== void 0 ? _f : this.text;
        this.fillStyle = dict.fillStyle;
        this.canvas.classList.add('shimmer-canvas');
    }
    on() {
        const { width, height } = this.canvas;
        // record the time we ran:
        this.keepTime();
        // clear and fill the canvas:
        this.ctx.clearRect(0, 0, width, height);
        if (this.font) {
            this.ctx.font = this.font;
        }
        this.ctx.fillStyle = this.animate();
        this.ctx.fillRect(0, 0, width, height);
        if (this.fillStyle) {
            this.ctx.fillStyle = this.fillStyle;
            this.ctx.fillRect(0, 0, width, height);
        }
        if (this.text) {
            this.ctx.fillText(this.text, 50, 50);
        }
    }
}
