var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import CheckboxField from '@components/checkboxField';
import RadioField from '@components/radioField';
import ripple from '@components/ripple';
import RadioForm from '@components/radioForm';
import { i18n } from '@lib/langPack';
import replaceContent from '@helpers/dom/replaceContent';
import setInnerHTML, { setDirection } from '@helpers/dom/setInnerHTML';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import Button from '@components/button';
import createContextMenu from '@helpers/dom/createContextMenu';
import Icon from '@components/icon';
const setContent = (element, content) => {
    if (content === true) {
    }
    else if (typeof (content) === 'string') {
        setInnerHTML(element, content);
    }
    else {
        element.append(content);
    }
};
export default class Row {
    constructor(options = {}) {
        var _a, _b, _c;
        this.freezed = false;
        if (options.checkboxFieldOptions) {
            options.checkboxField = new CheckboxField(Object.assign({ listenerSetter: options.listenerSetter }, options.checkboxFieldOptions));
        }
        const tagName = options.asLink ? 'a' : (options.radioField || options.checkboxField || options.asLabel ? 'label' : 'div');
        this.container = document.createElement(tagName);
        this.container.classList.add('row', 'no-subtitle');
        if (options.noWrap) {
            this.container.classList.add('no-wrap');
        }
        if (options.subtitle || options.subtitleLangKey) {
            const subtitle = this.subtitle;
            if (options.subtitleLangKey) {
                subtitle.append(i18n(options.subtitleLangKey, options.subtitleLangArgs));
            }
            else {
                setContent(subtitle, options.subtitle);
            }
            if (options.noWrap)
                subtitle.classList.add('no-wrap');
            if (options.subtitleRight) {
                this.container.append(this.subtitleRow = this.createRow());
                this.subtitleRow.classList.add('row-subtitle-row');
                const subtitleRight = this.subtitleRight = document.createElement('div');
                subtitleRight.classList.add('row-subtitle', 'row-subtitle-right');
                setContent(subtitleRight, options.subtitleRight);
                this.subtitleRow.append(subtitle, subtitleRight);
            }
        }
        let havePadding = !!options.havePadding;
        if (options.radioField || options.checkboxField) {
            if (options.radioField) {
                this.radioField = options.radioField;
                this.container.append(this.radioField.label);
                havePadding = true;
            }
            if (options.checkboxField) {
                this.checkboxField = options.checkboxField;
                const isToggle = options.checkboxField.label.classList.contains('checkbox-field-toggle');
                if (isToggle) {
                    this.container.classList.add('row-with-toggle');
                    options.titleRight = this.checkboxField.label;
                }
                else {
                    havePadding = true;
                    if (!this.checkboxField.span) {
                        this.checkboxField.label.classList.add('checkbox-field-absolute');
                    }
                    this.container.append(this.checkboxField.label);
                }
                if (options.withCheckboxSubtitle && !isToggle) {
                    (_a = options.checkboxKeys) !== null && _a !== void 0 ? _a : (options.checkboxKeys = ['Checkbox.Enabled', 'Checkbox.Disabled']);
                    const [enabledKey, disabledKey] = options.checkboxKeys;
                    const onChange = () => {
                        replaceContent(this.subtitle, i18n(this.checkboxField.checked ? enabledKey : disabledKey));
                    };
                    if (options.listenerSetter)
                        options.listenerSetter.add(this.checkboxField.input)('change', onChange);
                    else
                        this.checkboxField.input.addEventListener('change', onChange);
                }
            }
            const i = options.radioField || options.checkboxField;
            i.label.classList.add('disable-hover');
        }
        if (options.title || options.titleLangKey || options.titleRight || options.titleRightSecondary) {
            let c;
            const titleRightContent = options.titleRight || options.titleRightSecondary;
            if (titleRightContent) {
                this.container.append(c = this.titleRow = this.createRow());
                this.titleRow.classList.add('row-title-row');
            }
            else {
                c = this.container;
            }
            this._title = this.createTitle();
            if (options.noWrap)
                this.title.classList.add('no-wrap');
            if (options.title) {
                setContent(this.title, options.title);
            }
            else if (options.titleLangKey) {
                this.title.append(i18n(options.titleLangKey, options.titleLangArgs));
            }
            c.append(this.title);
            if (titleRightContent) {
                const titleRight = this.titleRight = document.createElement('div');
                titleRight.classList.add('row-title', 'row-title-right');
                if (options.titleRightSecondary) {
                    titleRight.classList.add('row-title-right-secondary');
                }
                setContent(titleRight, titleRightContent);
                c.append(titleRight);
            }
        }
        if (options.icon) {
            havePadding = true;
            // this.title.classList.add('tgico', 'tgico-' + options.icon);
            if ((_b = options.iconClasses) === null || _b === void 0 ? void 0 : _b.length) {
                this.container.append(Icon(options.icon, 'row-icon', ...options.iconClasses));
            }
            else {
                this.container.append(Icon(options.icon, 'row-icon'));
            }
            this.container.classList.add('row-with-icon');
        }
        if (havePadding) {
            this.container.classList.add('row-with-padding');
        }
        if (options.navigationTab) {
            let getInitArgs = options.navigationTab.getInitArgs;
            if (!getInitArgs) {
                const g = options.navigationTab.constructor.getInitArgs;
                if (g) {
                    // @ts-ignore
                    getInitArgs = () => g();
                }
            }
            let args = (_c = options.navigationTab.args) !== null && _c !== void 0 ? _c : getInitArgs === null || getInitArgs === void 0 ? void 0 : getInitArgs();
            options.clickable = () => __awaiter(this, void 0, void 0, function* () {
                if (args instanceof Promise) {
                    args = yield args;
                }
                // if(!Array.isArray(args)) {
                //   args = [args];
                // }
                const tab = options.navigationTab.slider.createTab(options.navigationTab.constructor);
                tab.open(args);
                const eventListener = tab.eventListener;
                if (eventListener && getInitArgs) {
                    eventListener.addEventListener('destroyAfter', (promise) => {
                        args = promise.then(() => getInitArgs());
                    });
                }
            });
        }
        if (options.clickable || options.radioField || options.checkboxField) {
            if (typeof (options.clickable) === 'function') {
                attachClickEvent(this.container, (e) => {
                    if (this.freezed)
                        return;
                    options.clickable(e);
                }, { listenerSetter: options.listenerSetter });
            }
            this.container.classList.add('row-clickable', 'hover-effect');
            if (!options.noRipple) {
                ripple(this.container);
            }
            /* if(options.radioField || options.checkboxField) {
              this.container.prepend(this.container.lastElementChild);
            } */
        }
        if (options.buttonRight || options.buttonRightLangKey) {
            options.rightContent = this.buttonRight = options.buttonRight instanceof HTMLElement ?
                options.buttonRight :
                Button('btn-primary btn-color-primary btn-control-small', { text: options.buttonRightLangKey });
        }
        if (options.rightTextContent) {
            options.rightContent = document.createElement('span');
            options.rightContent.classList.add('row-title-right-secondary');
            options.rightContent.textContent = options.rightTextContent;
        }
        if (options.rightContent) {
            options.rightContent.classList.add('row-right');
            this.container.classList.add('row-grid');
            this.container.append(options.rightContent);
        }
        if (options.contextMenu) {
            const { open } = createContextMenu(Object.assign(Object.assign({}, options.contextMenu), { listenTo: this.container, listenerSetter: options.listenerSetter }));
            this.openContextMenu = open;
        }
    }
    get title() {
        return this._title;
    }
    get subtitle() {
        var _a;
        return (_a = this._subtitle) !== null && _a !== void 0 ? _a : (this._subtitle = this.createSubtitle());
    }
    get midtitle() {
        var _a;
        return (_a = this._midtitle) !== null && _a !== void 0 ? _a : (this._midtitle = this.createMidtitle());
    }
    createRow() {
        const c = document.createElement('div');
        c.classList.add('row-row');
        return c;
    }
    createTitle() {
        const title = document.createElement('div');
        title.classList.add('row-title');
        setDirection(title);
        return title;
    }
    createSubtitle() {
        const subtitle = document.createElement('div');
        subtitle.classList.add('row-subtitle');
        setDirection(subtitle);
        if (this.title)
            this.title.after(subtitle);
        else
            this.container.prepend(subtitle);
        this.container.classList.remove('no-subtitle');
        return subtitle;
    }
    createMidtitle() {
        const midtitle = document.createElement('div');
        midtitle.classList.add('row-midtitle');
        this.subtitle.parentElement.insertBefore(midtitle, this.subtitle);
        return midtitle;
    }
    createMedia(size) {
        const media = document.createElement('div');
        return this.applyMediaElement(media, size);
    }
    applyMediaElement(media, size) {
        this.container.classList.add('row-with-padding');
        this.media = media;
        media.classList.add('row-media');
        if (size) {
            media.classList.add('row-media-' + size);
        }
        this.container.append(media);
        return media;
    }
    isDisabled() {
        return this.container.classList.contains('is-disabled');
    }
    toggleDisability(disable = !this.container.classList.contains('is-disabled')) {
        this.container.classList.toggle('is-disabled', disable);
        return () => this.toggleDisability(!disable);
    }
    disableWithPromise(promise) {
        const toggle = this.toggleDisability(true);
        promise.finally(() => {
            toggle();
        });
    }
    makeSortable() {
        const sortIcon = Icon('menu', 'row-sortable-icon');
        this.container.classList.add('row-sortable');
        this.container.append(sortIcon);
    }
    toggleSorting(enabled) {
        this.container.classList.toggle('cant-sort', !enabled);
    }
}
export const CreateRowFromCheckboxField = (checkboxField) => {
    return new Row({ checkboxField, listenerSetter: checkboxField.listenerSetter });
};
export const RadioFormFromRows = (rows, onChange) => {
    return RadioForm(rows.map((r) => ({ container: r.container, input: r.radioField.input })), onChange);
};
export const RadioFormFromValues = (values, onChange, fireInit) => {
    const name = 'name-' + (Math.random() * 0x7FFFFF | 0);
    let checkedRadioField;
    const rows = values.map(({ langPackKey, value, checked, textElement }) => {
        const row = new Row({
            radioField: new RadioField({
                textElement,
                langKey: langPackKey,
                name,
                value: '' + value
            })
        });
        if (checked) {
            checkedRadioField = row.radioField;
        }
        return row;
    });
    const form = RadioFormFromRows(rows, onChange);
    if (checkedRadioField) {
        if (fireInit)
            checkedRadioField.checked = true;
        else
            checkedRadioField.setValueSilently(true);
    }
    return form;
};
