import clamp from '@helpers/number/clamp';
import Icon from '@components/icon';
export const PLAYBACK_SPEED_MIN = .5;
export const PLAYBACK_SPEED_MAX = 2.5;
export const PLAYBACK_SPEEDS = [
    { value: .5, label: 'Slow' },
    { value: 1, label: 'Normal' },
    { value: 1.2, label: 'Medium' },
    { value: 1.5, label: 'Fast' },
    { value: 1.7, label: 'Very fast' },
    { value: 2, label: 'Super fast' }
];
export function normalizePlaybackSpeed(value) {
    return Math.round(clamp(value, PLAYBACK_SPEED_MIN, PLAYBACK_SPEED_MAX) * 10) / 10;
}
export function formatPlaybackSpeed(value) {
    const rounded = Math.round(value * 10) / 10;
    return `${rounded.toFixed(1)}x`;
}
export function getPlaybackSpeedSliderValue(value) {
    return normalizePlaybackSpeed(value);
}
function getOption(value) {
    const normalized = Math.round(value * 10) / 10;
    return PLAYBACK_SPEEDS.find((speed) => speed.value === normalized);
}
export function createPlaybackSpeedMenu(options) {
    const element = document.createElement('div');
    const sliderValue = document.createElement('span');
    const slider = document.createElement('input');
    const optionsElement = document.createElement('div');
    const optionButtons = [];
    element.className = 'btn-menu playback-speed-menu';
    element.setAttribute('role', 'menu');
    element.tabIndex = -1;
    const sliderRow = document.createElement('div');
    sliderRow.className = 'playback-speed-menu__slider-row';
    sliderValue.className = 'playback-speed-menu__slider-value';
    sliderValue.dataset.testid = 'playback-speed-current';
    slider.type = 'range';
    slider.className = 'playback-speed-menu__slider';
    slider.min = '' + PLAYBACK_SPEED_MIN;
    slider.max = '' + PLAYBACK_SPEED_MAX;
    slider.step = '.1';
    slider.setAttribute('aria-label', 'Playback speed');
    slider.dataset.testid = 'playback-speed-slider';
    sliderRow.append(sliderValue, slider);
    const separator = document.createElement('hr');
    optionsElement.className = 'playback-speed-menu__options';
    optionsElement.setAttribute('role', 'group');
    PLAYBACK_SPEEDS.forEach((speed) => {
        const button = document.createElement('button');
        const value = document.createElement('span');
        const label = document.createElement('span');
        const check = Icon('check', 'playback-speed-menu__check');
        button.type = 'button';
        button.className = 'playback-speed-menu__option';
        button.setAttribute('role', 'menuitemradio');
        button.setAttribute('aria-checked', 'false');
        button.tabIndex = -1;
        button.dataset.speed = '' + speed.value;
        button.dataset.testid = `playback-speed-option-${speed.value}`;
        value.className = 'playback-speed-menu__option-value';
        value.textContent = formatPlaybackSpeed(speed.value);
        label.className = 'playback-speed-menu__option-label';
        label.textContent = speed.label;
        button.append(value, label, check);
        button.addEventListener('click', () => {
            options.onChange(speed.value);
            options.onClose();
        });
        optionButtons.push(button);
        optionsElement.append(button);
    });
    const moveFocus = (button, offset) => {
        const index = optionButtons.indexOf(button);
        const next = (index + offset + optionButtons.length) % optionButtons.length;
        optionButtons[next].focus();
    };
    const onKeyDown = (event) => {
        if (event.key === 'Escape') {
            event.preventDefault();
            options.onClose();
            return;
        }
        const target = event.target;
        const option = target.closest('.playback-speed-menu__option');
        if (!option) {
            return;
        }
        if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
            event.preventDefault();
            moveFocus(option, 1);
        }
        else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
            event.preventDefault();
            moveFocus(option, -1);
        }
        else if (event.key === 'Home') {
            event.preventDefault();
            optionButtons[0].focus();
        }
        else if (event.key === 'End') {
            event.preventDefault();
            optionButtons[optionButtons.length - 1].focus();
        }
    };
    const onSliderInput = () => {
        options.onChange(Number(slider.value));
        update();
    };
    element.addEventListener('keydown', onKeyDown);
    slider.addEventListener('input', onSliderInput);
    element.append(sliderRow, separator, optionsElement);
    const update = () => {
        var _a;
        const current = options.getValue();
        sliderValue.textContent = formatPlaybackSpeed(current);
        slider.value = '' + getPlaybackSpeedSliderValue(current);
        const selected = (_a = getOption(current)) === null || _a === void 0 ? void 0 : _a.value;
        optionButtons.forEach((button) => {
            var _a;
            const active = Number(button.dataset.speed) === selected;
            button.classList.toggle('active', active);
            button.setAttribute('aria-checked', '' + active);
            (_a = button.querySelector('.playback-speed-menu__check')) === null || _a === void 0 ? void 0 : _a.classList.toggle('hide', !active);
        });
    };
    return {
        element,
        update,
        focus() {
            slider.focus();
        },
        dispose() {
            element.removeEventListener('keydown', onKeyDown);
            slider.removeEventListener('input', onSliderInput);
            optionButtons.forEach((button) => button.replaceWith(button.cloneNode(true)));
            element.remove();
        }
    };
}
