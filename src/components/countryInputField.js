import IS_EMOJI_SUPPORTED from '@environment/emojiSupport';
import cancelEvent from '@helpers/dom/cancelEvent';
import findUpClassName from '@helpers/dom/findUpClassName';
import findUpTag from '@helpers/dom/findUpTag';
import setInnerHTML from '@helpers/dom/setInnerHTML';
import fastSmoothScroll from '@helpers/fastSmoothScroll';
import { randomLong } from '@helpers/random';
import I18n, { i18n } from '@lib/langPack';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import host, {HOST_EVENTS} from '@/host';
import { getCountryEmoji } from '@vendor/emoji';
import InputField from '@components/inputField';
import Scrollable from '@components/scrollable';
import backend from '@backend';
let countries;
const setCountries = () => {
    countries = I18n.countriesList
        .filter((country) => !backend.model.auth.isCountryHidden(country))
        .sort((a, b) => backend.model.auth.countryLabel(a).localeCompare(backend.model.auth.countryLabel(b)));
};
let init = () => {
    init = undefined;
    setCountries();
    host.events.on(HOST_EVENTS.LANGUAGE_APPLY, () => {
        setCountries();
    });
};
const VIRTUAL_COUNTRIES = new Set(['FT']);
export function filterCountries(value, excludeVirtual) {
    init === null || init === void 0 ? void 0 : init();
    value = value.toLowerCase();
    const filtered = countries.filter((c) => {
        if (excludeVirtual && VIRTUAL_COUNTRIES.has(c.iso2)) {
            return false;
        }
        const names = [
            c.name,
            backend.model.auth.countryDefaultName(c),
            c.iso2
        ];
        names.filter(Boolean).forEach((name) => {
            const abbr = name.split(' ').filter((word) => /\w/.test(word)).map((word) => word[0]).join('');
            if (abbr.length > 1) {
                names.push(abbr);
            }
        });
        const good = !!names.filter(Boolean).find((str) => str.toLowerCase().indexOf(value) !== -1) /*  === 0 */; // i.test(c.name);
        return good;
    });
    return filtered;
}
export function sortCountries(countries) {
    return countries.sort((a, b) => backend.model.auth.countryLabel(a).localeCompare(backend.model.auth.countryLabel(b)));
}
export default class CountryInputField extends InputField {
    constructor(options = {}) {
        super(Object.assign({ label: 'Country', name: randomLong() }, options));
        this.options = options;
        this.mouseDownHandlerAttached = false;
        this.hidePicker = () => {
            if (this.hideTimeout !== undefined)
                return;
            this.selectWrapper.classList.remove('active');
            this.hideTimeout = window.setTimeout(() => {
                this.selectWrapper.classList.add('hide');
                this.hideTimeout = undefined;
            }, 200);
        };
        this.selectCountryByTarget = (target) => {
            var _a, _b;
            const defaultName = target.querySelector('[data-default-name]').dataset.defaultName;
            const phoneCodeEl = target.querySelector('.phone-code');
            const phoneCode = phoneCodeEl === null || phoneCodeEl === void 0 ? void 0 : phoneCodeEl.innerText;
            const countryCode = phoneCode && phoneCode.replace(/\D/g, '');
            this.value = i18n(defaultName);
            this.lastCountrySelected = countries.find((c) => backend.model.auth.countryDefaultName(c) === defaultName);
            this.lastCountryCodeSelected = countryCode && backend.model.auth.countryCodes(this.lastCountrySelected).find((_countryCode) => backend.model.auth.countryDialCode(_countryCode) === countryCode);
            (_b = (_a = this.options).onCountryChange) === null || _b === void 0 ? void 0 : _b.call(_a, this.lastCountrySelected, this.lastCountryCodeSelected);
            this.hidePicker();
        };
        init === null || init === void 0 ? void 0 : init();
        this.liMap = new Map();
        this.container.classList.add('input-select');
        const selectWrapper = this.selectWrapper = document.createElement('div');
        selectWrapper.classList.add('select-wrapper', 'z-depth-3', 'hide');
        const arrowDown = document.createElement('span');
        arrowDown.classList.add('arrow', 'arrow-down');
        this.container.append(arrowDown);
        const selectList = document.createElement('ul');
        selectWrapper.appendChild(selectList);
        this.scroll = new Scrollable(selectWrapper);
        let initSelect = () => {
            initSelect = null;
            countries.forEach((c) => {
                if (options.noPhoneCodes && VIRTUAL_COUNTRIES.has(c.iso2)) {
                    return;
                }
                const emoji = getCountryEmoji(c.iso2);
                const liArr = [];
                const codes = backend.model.auth.countryCodes(c);
                for (let i = 0, length = Math.min(codes.length, options.noPhoneCodes ? 1 : Infinity); i < length; ++i) {
                    const countryCode = codes[i];
                    const li = document.createElement('li');
                    const wrapped = wrapEmojiText(emoji);
                    if (IS_EMOJI_SUPPORTED) {
                        const spanEmoji = document.createElement('span');
                        setInnerHTML(spanEmoji, wrapped);
                        li.append(spanEmoji);
                    }
                    else {
                        setInnerHTML(li, wrapped);
                    }
                    const defaultName = backend.model.auth.countryDefaultName(c);
                    const el = i18n(defaultName);
                    el.dataset.defaultName = defaultName;
                    li.append(el);
                    if (!options.noPhoneCodes) {
                        const span = document.createElement('span');
                        span.classList.add('phone-code');
                        span.innerText = '+' + backend.model.auth.countryDialCode(countryCode);
                        li.appendChild(span);
                    }
                    liArr.push(li);
                    selectList.append(li);
                }
                this.liMap.set(c.iso2, liArr);
            });
            selectList.addEventListener('mousedown', (e) => {
                if (e.button !== 0) { // other buttons but left shall not pass
                    return;
                }
                const target = findUpTag(e.target, 'LI');
                this.selectCountryByTarget(target);
                // console.log('clicked', e, countryName, phoneCode);
            });
            this.container.appendChild(selectWrapper);
        };
        initSelect();
        this.input.addEventListener('focus', (e) => {
            if (initSelect) {
                initSelect();
            }
            else {
                countries.forEach((c) => {
                    const arr = this.liMap.get(c.iso2);
                    if (!arr)
                        return;
                    arr.forEach((li) => li.style.display = '');
                });
            }
            clearTimeout(this.hideTimeout);
            this.hideTimeout = undefined;
            selectWrapper.classList.remove('hide');
            void selectWrapper.offsetWidth; // reflow
            selectWrapper.classList.add('active');
            this.select();
            fastSmoothScroll({
                // container: page.pageEl.parentElement.parentElement,
                container: findUpClassName(this.container, 'scrollable-y'),
                element: this.input,
                position: 'start',
                margin: 4
            });
            setTimeout(() => {
                if (!this.mouseDownHandlerAttached) {
                    document.addEventListener('mousedown', onMouseDown, { capture: true });
                    this.mouseDownHandlerAttached = true;
                }
            }, 0);
        });
        const onMouseDown = (e) => {
            if (findUpClassName(e.target, 'input-select')) {
                return;
            }
            if (e.target === this.input) {
                return;
            }
            this.hidePicker();
            this.removeDocumentMouseDownHandler();
        };
        this.documentMouseDownHandler = onMouseDown;
        /* false && this.input.addEventListener('blur', function(this: typeof this.input, e) {
          hidePicker();
    
          e.cancelBubble = true;
        }, {capture: true}); */
        const onKeyPress = (e) => {
            const key = e.key;
            if (e.ctrlKey || key === 'Control')
                return false;
            // let i = new RegExp('^' + this.value, 'i');
            const filtered = new Set(filterCountries(this.value).map((c) => c.iso2));
            this.liMap.forEach((arr, iso2) => {
                arr.forEach((li) => li.style.display = filtered.has(iso2) ? '' : 'none');
            });
            // Код ниже автоматически выберет страну если она осталась одна при поиске
            /* if(matches.length === 1 && matches[0].li.length === 1) {
              if(matches[0].name === lastCountrySelected) return false;
              //console.log('clicking', matches[0]);
      
              var clickEvent = document.createEvent('MouseEvents');
              clickEvent.initEvent('mousedown', true, true);
              matches[0].li[0].dispatchEvent(clickEvent);
              return false;
            } else  */ if (!filtered.size) {
                countries.forEach((c) => {
                    const arr = this.liMap.get(c.iso2);
                    if (!arr) {
                        return;
                    }
                    arr.forEach((li) => li.style.display = '');
                });
            }
            else if (filtered.size === 1 && key === 'Enter') {
                cancelEvent(e);
                this.selectCountryByTarget(this.liMap.get([...filtered][0])[0]);
            }
        };
        this.input.addEventListener('keyup', onKeyPress);
        this.input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                onKeyPress(e);
            }
        });
        arrowDown.addEventListener('mousedown', (e) => {
            if (this.input.matches(':focus')) {
                this.hidePicker();
                this.input.blur();
            }
            else {
                e.cancelBubble = true;
                e.preventDefault();
                this.input.focus();
            }
        });
    }
    getSelected() {
        return { country: this.lastCountrySelected, code: this.lastCountryCodeSelected };
    }
    selectCountryByIso2(iso2) {
        this.selectCountryByTarget(this.liMap.get(iso2)[0]);
    }
    override(country, code, countryName) {
        var _a, _b;
        this.setValueSilently(country ? i18n(backend.model.auth.countryDefaultName(country)) : countryName);
        this.lastCountrySelected = country;
        this.lastCountryCodeSelected = code;
        (_b = (_a = this.options).onCountryChange) === null || _b === void 0 ? void 0 : _b.call(_a, this.lastCountrySelected, this.lastCountryCodeSelected);
    }
    removeDocumentMouseDownHandler() {
        if (!this.mouseDownHandlerAttached)
            return;
        document.removeEventListener('mousedown', this.documentMouseDownHandler, { capture: true });
        this.mouseDownHandlerAttached = false;
    }
    destroy() {
        this.removeDocumentMouseDownHandler();
        if (this.hideTimeout !== undefined) {
            clearTimeout(this.hideTimeout);
            this.hideTimeout = undefined;
        }
        this.scroll.destroy();
        this.container.remove();
    }
}
