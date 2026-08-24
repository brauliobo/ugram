import { attachClickEvent } from '@helpers/dom/clickEvent';
import ListenerSetter from '@helpers/listenerSetter';
import { i18n } from '@lib/langPack';
import ButtonIcon from '@components/buttonIcon';
import ConnectionStatusComponent from '@components/connectionStatus';
import Icon from '@components/icon';
import InputField from '@components/inputField';
import ProgressivePreloader from '@components/preloader';
import SetTransition from '@components/singleTransition';
export default class InputSearch {
    constructor(options = {}) {
        var _a;
        this.prevValue = '';
        this.timeout = 0;
        this.setArrowBack = (arrowBack) => {
            if (this.arrowBack === arrowBack)
                return;
            this.arrowBack = arrowBack;
            this.container.classList.toggle('with-arrow-back', arrowBack);
            if (arrowBack && !this.backBtn) {
                this.backBtn = this.createButtonIcon('arrow_prev', 'input-search-icon', 'input-search-back');
                this.container.append(this.backBtn);
                attachClickEvent(this.backBtn, this.onBack, { listenerSetter: this.listenerSetter, cancelMouseDown: true });
            }
            this.searchIcon.classList.toggle('hide', arrowBack);
            this.backBtn && this.backBtn.classList.toggle('hide', !arrowBack);
            this.clearBtn.classList.toggle('always-visible', !arrowBack && !!this.alwaysShowClear);
        };
        this.setPlaceholder = (langPackKey, args) => {
            if (this.currentLangPackKey === langPackKey)
                return;
            this.currentLangPackKey = langPackKey;
            const oldPlaceholder = this.currentPlaceholder;
            if (oldPlaceholder) {
                SetTransition({
                    element: oldPlaceholder,
                    className: 'is-hiding',
                    forwards: true,
                    duration: ConnectionStatusComponent.ANIMATION_DURATION,
                    onTransitionEnd: () => {
                        oldPlaceholder.remove();
                    }
                });
            }
            this.currentPlaceholder = i18n(langPackKey, args);
            this.currentPlaceholder.classList.add(...[
                'input-search-placeholder',
                !this.noPlaceholderAnimation && 'will-animate'
            ].filter(Boolean));
            this.container.append(this.currentPlaceholder);
        };
        this.onInput = () => {
            var _a;
            if (!this.onChange)
                return;
            const { value, prevValue } = this;
            if (value === prevValue) {
                return;
            }
            this.prevValue = value;
            if (((_a = this.verifyDebounce) === null || _a === void 0 ? void 0 : _a.call(this, value, prevValue)) === false) {
                this.clearTimeout(false);
                this.onChange(value);
                return;
            }
            this.clearTimeout(true);
            this.timeout = window.setTimeout(() => {
                var _a;
                (_a = this.onDebounce) === null || _a === void 0 ? void 0 : _a.call(this, false);
                this.onChange(value);
            }, this.debounceTime);
        };
        this.onKeyDown = (e) => {
            if (e.key !== 'Enter' || !this.onEnter)
                return;
            const value = this.value;
            if (!value)
                return;
            this.onEnter(value);
        };
        this.onClearClick = (e) => {
            var _a, _b;
            const isEmpty = this.inputField.isEmpty();
            this.value = '';
            (_a = this.onChange) === null || _a === void 0 ? void 0 : _a.call(this, '');
            (_b = this.onClear) === null || _b === void 0 ? void 0 : _b.call(this, e, isEmpty);
        };
        this.clearTimeout = (debounceStart) => {
            var _a;
            clearTimeout(this.timeout);
            (_a = this.onDebounce) === null || _a === void 0 ? void 0 : _a.call(this, debounceStart);
        };
        this.inputField = new InputField({
            // placeholder,
            plainText: true,
            withBorder: !options.noBorder
        });
        this.listenerSetter = new ListenerSetter();
        this.container = this.inputField.container;
        this.container.classList.remove('input-field');
        this.container.classList.add('input-search');
        if (options.oldStyle) {
            this.container.classList.add('old-style');
        }
        this.onChange = options.onChange;
        this.onClear = options.onClear;
        this.onDebounce = options.onDebounce;
        this.onBack = options.onBack;
        this.onEnter = options.onEnter;
        this.debounceTime = (_a = options.debounceTime) !== null && _a !== void 0 ? _a : 300;
        this.verifyDebounce = options.verifyDebounce;
        this.alwaysShowClear = options.alwaysShowClear;
        this.noPlaceholderAnimation = options.noPlaceholderAnimation;
        const input = this.input = this.inputField.input;
        input.classList.add('input-search-input');
        if (!options.noFocusEffect) {
            input.classList.add('with-focus-effect');
        }
        const searchIcon = this.searchIcon = this.createIcon('search', 'input-search-icon');
        const clearBtn = this.clearBtn = this.createButtonIcon('close', 'input-search-clear');
        this.listenerSetter.add(input)('input', this.onInput);
        this.listenerSetter.add(input)('keydown', this.onKeyDown);
        attachClickEvent(clearBtn, this.onClearClick, { listenerSetter: this.listenerSetter, cancelMouseDown: true });
        if (options.placeholder) {
            input.placeholder = ' ';
            this.setPlaceholder(options.placeholder);
        }
        if (options.onFocusChange) {
            this.listenerSetter.add(input)('focusin', () => {
                var _a;
                (_a = options.onFocusChange) === null || _a === void 0 ? void 0 : _a.call(options, true);
            });
            this.listenerSetter.add(input)('focusout', () => {
                var _a;
                (_a = options.onFocusChange) === null || _a === void 0 ? void 0 : _a.call(options, false);
            });
        }
        this.container.append(searchIcon, clearBtn);
        this.setArrowBack(options.arrowBack);
    }
    createButtonIcon(icon, ...args) {
        args !== null && args !== void 0 ? args : (args = []);
        args.push('input-search-part', 'input-search-button');
        return ButtonIcon(icon + ' ' + args.join(' '), { noRipple: true });
    }
    createIcon(icon, ...args) {
        return Icon(icon, 'input-search-part', ...args);
    }
    isLoading() {
        return this.container.classList.contains('is-connecting');
    }
    toggleLoading(loading) {
        var _a, _b;
        const another = this.arrowBack ? this.clearBtn : this.searchIcon;
        if (!this.statusPreloader) {
            this.statusPreloader = new ProgressivePreloader({ cancelable: false });
            this.statusPreloader.constructContainer({ color: 'transparent', bold: true });
            (_b = (_a = this.statusPreloader).construct) === null || _b === void 0 ? void 0 : _b.call(_a);
            this.statusPreloader.preloader.classList.add('is-visible', 'will-animate');
            another.classList.add('will-animate');
        }
        if (loading && !this.statusPreloader.preloader.parentElement) {
            this.container.append(this.statusPreloader.preloader);
        }
        this.statusPreloader.preloader.classList.toggle('is-hiding', !loading);
        another.classList.toggle('is-hiding', loading || (another === this.clearBtn && this.inputField.isEmpty()));
        SetTransition({
            element: this.container,
            className: 'is-connecting',
            forwards: loading,
            duration: ConnectionStatusComponent.ANIMATION_DURATION,
            onTransitionEnd: loading ? undefined : () => {
                this.statusPreloader.preloader.remove();
            }
            // useRafs: this.statusPreloader.preloader.isConnected ? 0 : 2
        });
    }
    get value() {
        return this.inputField.value;
    }
    set value(value) {
        this.prevValue = value;
        this.clearTimeout(false);
        this.inputField.value = value;
    }
    remove() {
        this.clearTimeout(false);
        this.verifyDebounce = undefined;
        this.listenerSetter.removeAll();
    }
}
