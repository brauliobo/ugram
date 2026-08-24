import safeAssign from '@helpers/object/safeAssign';
import RangeSelector from '@components/rangeSelector';
export default class RangeStepsSelector {
    constructor(options) {
        var _a;
        this.onIndex = (index) => {
            var _a;
            (_a = this.onValue) === null || _a === void 0 ? void 0 : _a.call(this, this.steps[index][1]);
            this.optionsElements.forEach(({ container }, idx) => {
                container.classList.toggle('active', index >= idx);
                container.classList.toggle('is-chosen', index === idx);
            });
        };
        safeAssign(this, options);
        (_a = this.generateSteps) !== null && _a !== void 0 ? _a : (this.generateSteps = (values) => values.map(this.generateStep));
        const container = this.container = document.createElement('div');
        container.classList.add('range-setting-selector', 'range-steps-selector');
        this.middleware.onClean(() => {
            this.range.removeListeners();
        });
        const range = this.range = new RangeSelector({ step: 1 });
        range.setListeners();
        range.setHandlers({
            onScrub: this.onIndex
        });
        container.append(range.container);
    }
    createOption(label, idx, maxIndex) {
        const option = document.createElement('div');
        option.classList.add('range-setting-selector-option');
        const text = document.createElement('div');
        text.classList.add('range-setting-selector-option-text');
        text.replaceChildren(label);
        option.append(text);
        option.style.left = `${idx / maxIndex * 100}%`;
        if (idx === 0 && !this.noFirstLast)
            option.classList.add('is-first');
        else if (idx === maxIndex) {
            option.style.left = '';
            option.style.right = '0';
            !this.noFirstLast && option.classList.add('is-last');
        }
        return { container: option, text };
    }
    setSteps(steps, index) {
        if (this.optionsElements) {
            this.optionsElements.forEach(({ container }) => container.remove());
        }
        const maxIndex = steps.length - 1;
        this.range.setMinMax(0, maxIndex);
        this.steps = steps;
        this.optionsElements = steps.map(([label], idx) => {
            const option = this.createOption(label, idx, maxIndex);
            this.range.container.append(option.container);
            return option;
        });
        if (index !== undefined) {
            this.setIndex(index);
        }
    }
    setIndex(index) {
        this.range.setProgress(index);
        this.onIndex(index);
    }
    removeListeners() {
        this.range.removeListeners();
    }
    get value() {
        return this.steps[this.range.value][1];
    }
}
