import { fastRaf } from '@helpers/schedulers';
import { AnimatedSuper } from '@components/animatedSuper';
export class AnimatedCounter {
    constructor(options) {
        var _a;
        this.decimals = [];
        this.previousNumber = 0;
        this.reverse = options.reverse;
        this.duration = (_a = options.duration) !== null && _a !== void 0 ? _a : AnimatedSuper.DEFAULT_DURATION;
        this.container = document.createElement('div');
        this.container.className = AnimatedCounter.BASE_CLASS;
        this.calculateWidth = options.calculateWidth;
        if (this.calculateWidth) {
            this.container.classList.add('animated-counter-dynamic-width');
        }
        if (options.prefix) {
            const prefixContainer = document.createElement('div');
            prefixContainer.className = AnimatedCounter.BASE_CLASS + '-decimal-prefix';
            prefixContainer.innerText = this.prefix = options.prefix;
            this.container.append(prefixContainer);
            this.prefixContainer = prefixContainer;
        }
    }
    getDecimal(index) {
        if (this.decimals[index])
            return this.decimals[index];
        const item = document.createElement('div');
        item.className = AnimatedCounter.BASE_CLASS + '-decimal';
        const placeholder = document.createElement('div');
        placeholder.className = AnimatedCounter.BASE_CLASS + '-decimal-placeholder';
        const animatedSuper = new AnimatedSuper({ duration: this.duration });
        animatedSuper.container.className = AnimatedCounter.BASE_CLASS + '-decimal-wrapper';
        item.append(placeholder, animatedSuper.container);
        this.container.append(item);
        return this.decimals[index] = { container: item, placeholder, animatedSuper };
    }
    clear(number) {
        if (this.clearTimeout)
            clearTimeout(this.clearTimeout);
        const decimals = ('' + number).length;
        if (decimals >= this.decimals.length) {
            return;
        }
        this.clearTimeout = window.setTimeout(() => {
            const byDecimal = this.decimals.splice(decimals, this.decimals.length - decimals);
            byDecimal.forEach((decimal) => {
                decimal.container.remove();
            });
        }, this.duration);
    }
    hideLeft(number) {
        const decimals = ('' + number).length;
        const byDecimal = this.decimals.slice(decimals); // this.decimals.splice(deleteCount, this.decimals.length - deleteCount);
        byDecimal.forEach((decimal) => {
            const previousDecimalNumber = +decimal.placeholder.innerText || 0;
            const row = decimal.animatedSuper.getRow(AnimatedCounter.EMPTY_INDEX, true);
            decimal.animatedSuper.animate(AnimatedCounter.EMPTY_INDEX, previousDecimalNumber, this.reverse ? number < this.previousNumber : number > this.previousNumber, true);
        });
        this.clear(number);
    }
    setCount(number, noRaf) {
        // this.prepareNumber(number);
        const texts = [];
        const nextRows = [];
        const previousByDecimal = Array.from('' + this.previousNumber).map((n) => +n);
        const byDecimal = Array.from('' + number).map((n) => +n);
        byDecimal.forEach((decimalNumber, idx) => {
            var _a;
            const decimal = this.getDecimal(idx);
            const row = decimal.animatedSuper.getRow(decimalNumber, true);
            const previousDecimalNumber = (_a = previousByDecimal[idx]) !== null && _a !== void 0 ? _a : AnimatedCounter.EMPTY_INDEX;
            const text = '' + decimalNumber;
            row.innerText = decimal.placeholder.innerText = text;
            texts.push(text);
            nextRows.push(row);
            decimal.animatedSuper.animate(decimalNumber, previousDecimalNumber, this.reverse ? number < this.previousNumber : number > this.previousNumber, true);
        });
        const setWidth = () => {
            let width;
            if (typeof (calculateWidth) === 'boolean') {
                width = nextRows.reduce((sum, row) => sum + row.clientWidth, 0);
                if (this.prefixContainer) {
                    width += this.prefixContainer.clientWidth;
                }
            }
            else {
                const text = (this.prefix || '') + texts.join('');
                width = calculateWidth(text);
            }
            this.container.style.setProperty('--width', width + 'px');
        };
        const { calculateWidth } = this;
        if (calculateWidth) {
            noRaf ? setWidth() : fastRaf(setWidth);
        }
        this.hideLeft(number);
        // this.clear(number);
        this.previousNumber = number;
    }
    destroy() {
        this.decimals.forEach((decimal) => {
            decimal.animatedSuper.destroy();
        });
    }
}
AnimatedCounter.EMPTY_INDEX = -1;
AnimatedCounter.BASE_CLASS = 'animated-counter';
