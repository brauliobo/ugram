import attachGrabListeners from '@helpers/dom/attachGrabListeners';
import clamp from '@helpers/number/clamp';
import safeAssign from '@helpers/object/safeAssign';
import I18n from '@lib/langPack';
export default class RangeSelector {
    constructor(options, value = 0) {
        this.mousedown = false;
        this.events = {};
        this.withTransition = false;
        this.useTransform = false;
        this.useProperty = false;
        this.vertical = false;
        this.offsetAxisValue = 0;
        this.onMouseMove = (event) => {
            this.scrub(event);
        };
        this.onMouseDown = (event) => {
            var _a;
            this.rect = this.container.getBoundingClientRect();
            this.mousedown = true;
            this.scrub(event);
            this.container.classList.add('is-focused');
            ((_a = this.events) === null || _a === void 0 ? void 0 : _a.onMouseDown) && this.events.onMouseDown(event);
        };
        this.onMouseUp = (event) => {
            var _a;
            this.mousedown = false;
            this.container.classList.remove('is-focused');
            ((_a = this.events) === null || _a === void 0 ? void 0 : _a.onMouseUp) && this.events.onMouseUp(event);
        };
        this.onInput = () => {
            var _a;
            const value = +this.seek.value;
            this.setFilled(value);
            ((_a = this.events) === null || _a === void 0 ? void 0 : _a.onScrub) && this.events.onScrub(value);
        };
        safeAssign(this, options);
        this.container = document.createElement('div');
        this.container.classList.add('progress-line');
        // there is no sense in using transition with transform, because it is updating every frame
        if (this.useTransform) {
            this.container.classList.add('use-transform');
        }
        else if (this.withTransition) {
            this.container.classList.add('with-transition');
        }
        this.filled = document.createElement('div');
        this.filled.classList.add('progress-line__filled');
        const seek = this.seek = document.createElement('input');
        seek.classList.add('progress-line__seek');
        seek.type = 'range';
        seek.step = '' + this.step;
        this.setMinMax(this.min, this.max);
        seek.value = '' + value;
        if (value) {
            this.setProgress(value);
        }
        const stepStr = '' + this.step;
        const index = stepStr.indexOf('.');
        this.decimals = index === -1 ? 0 : stepStr.length - index - 1;
        this.container.append(this.filled, seek);
    }
    setMinMax(min, max) {
        var _a, _b;
        this.min = min !== null && min !== void 0 ? min : ((_a = this.min) !== null && _a !== void 0 ? _a : (this.min = 0));
        this.max = max !== null && max !== void 0 ? max : ((_b = this.max) !== null && _b !== void 0 ? _b : (this.max = 0));
        this.seek.min = '' + min;
        this.seek.max = '' + max;
    }
    get value() {
        return +this.seek.value;
    }
    setHandlers(events) {
        this.events = events;
    }
    setListeners() {
        this.seek.addEventListener('input', this.onInput);
        this._removeListeners = attachGrabListeners(this.container, this.onMouseDown, this.onMouseMove, this.onMouseUp);
    }
    setProgress(value) {
        this.seek.value = '' + value;
        this.setFilled(+this.seek.value); // clamp
    }
    addProgress(value) {
        this.seek.value = '' + (+this.seek.value + value);
        this.setFilled(+this.seek.value); // clamp
    }
    setFilled(value) {
        let percents = (value - this.min) / (this.max - this.min);
        percents = clamp(percents, 0, 1);
        // using scaleX and width even with vertical because it will be rotated
        if (this.useTransform) {
            this.filled.style.transform = `scaleX(${percents})`;
        }
        else if (this.useProperty) {
            this.container.style.setProperty('--progress', '' + percents);
        }
        else {
            this.filled.style.width = (percents * 100) + '%';
        }
    }
    /**
     * Make sure rect is set
     * @returns value [0..1]
     */
    getValueByEvent(event) {
        let rectMax = this.vertical ? this.rect.height : this.rect.width;
        if (this.offsetAxisValue) {
            rectMax -= this.offsetAxisValue;
        }
        let offsetAxisValue = clamp(this.vertical ?
            -(event.y - this.rect.bottom) :
            event.x - this.rect.left - this.offsetAxisValue / 2 /*  - 30 */, 0, rectMax);
        if (!this.vertical && I18n.getIsRTL()) {
            offsetAxisValue = rectMax - offsetAxisValue;
        }
        return offsetAxisValue / rectMax;
    }
    scrub(event, snapValue) {
        var _a;
        let value = this.min + (this.getValueByEvent(event) * (this.max - this.min));
        if ((value - this.min) < ((this.max - this.min) / 2)) {
            value -= this.step / 10;
        }
        value = +value.toFixed(this.decimals);
        value = clamp(value, this.min, this.max);
        if (snapValue)
            value = snapValue(value);
        // this.seek.value = '' + value;
        // this.onInput();
        this.setProgress(value);
        ((_a = this.events) === null || _a === void 0 ? void 0 : _a.onScrub) && this.events.onScrub(value);
        return value;
    }
    removeListeners() {
        if (this._removeListeners) {
            this._removeListeners();
            this._removeListeners = null;
        }
        this.seek.removeEventListener('input', this.onInput);
        this.events = {};
    }
}
