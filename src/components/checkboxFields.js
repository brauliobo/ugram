import cancelEvent from '@helpers/dom/cancelEvent';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import findUpAsChild from '@helpers/dom/findUpAsChild';
import safeAssign from '@helpers/object/safeAssign';
import CheckboxField from '@components/checkboxField';
import Icon from '@components/icon';
import Row from '@components/row';
import { toastNew } from '@components/toast';
export default class CheckboxFields {
    constructor(options) {
        safeAssign(this, options);
    }
    createField(info, isNested) {
        var _a, _b, _c;
        if (info.nestedTo && !isNested) {
            return;
        }
        const asInner = isNested && !this.round;
        const accordionIcon = Icon('down', 'accordion-icon');
        let rightContent;
        if (this.round && !asInner && info.nested) {
            rightContent = document.createElement('div');
            rightContent.classList.add('accordion-right-button');
        }
        const row = info.row = new Row({
            titleLangKey: asInner ? undefined : info.text,
            titleLangArgs: asInner ? undefined : info.textArgs,
            checkboxField: info.checkboxField = new CheckboxField({
                text: asInner ? info.text : undefined,
                textArgs: asInner ? info.textArgs : undefined,
                checked: info.nested ? false : info.checked,
                toggle: this.round ? undefined : !isNested,
                listenerSetter: this.listenerSetter,
                restriction: this.asRestrictions && !isNested,
                name: info.name,
                round: this.round
            }),
            listenerSetter: this.listenerSetter,
            subtitleLangKey: info.description,
            clickable: info.nested ? (e) => {
                var _a;
                if (this.round ?
                    !findUpAsChild(e.target, rightContent) && e.target !== rightContent :
                    findUpAsChild(e.target, row.checkboxField.label)) {
                    if (row.checkboxField.input.disabled) {
                        const checked = row.checkboxField.checked;
                        info.nested.forEach((field) => {
                            field.checkboxField.checked = !checked;
                        });
                    }
                    else {
                        row.checkboxField.checked = !row.checkboxField.checked;
                    }
                    return;
                }
                cancelEvent(e);
                row.container.classList.toggle('accordion-toggler-expanded');
                accordion.classList.toggle('is-expanded');
                (_a = this.onExpand) === null || _a === void 0 ? void 0 : _a.call(this, info);
            } : undefined,
            rightContent
        });
        row.container.classList.add('accordion-row');
        if (info.restrictionText) {
            if (!info.nestedTo) {
                const circle = info.checkboxField.label.lastElementChild.firstElementChild;
                circle.classList.add('with-lock');
                circle.append(Icon('premium_lock', 'checkbox-caption-lock'));
            }
            info.checkboxField.input.disabled = true;
            if (!info.nested)
                attachClickEvent(info.row.container, (e) => {
                    toastNew({ langPackKey: info.restrictionText });
                }, { listenerSetter: this.listenerSetter });
        }
        const nodes = [row.container];
        let accordion, nestedCounter;
        if (info.nested) {
            const container = accordion = document.createElement('div');
            container.classList.add('accordion');
            container.style.setProperty('--max-height', info.nested.length * 48 + 'px');
            const _info = info;
            info.nested.forEach((info) => {
                var _a;
                (_a = info.nestedTo) !== null && _a !== void 0 ? _a : (info.nestedTo = _info);
                container.append(...this.createField(info, true).nodes);
            });
            nodes.push(container);
            nestedCounter = info.nestedCounter = document.createElement('b');
            nestedCounter.classList.add('accordion-counter');
            this.setNestedCounter(info);
            row.container.classList.add('accordion-toggler');
            if (this.round) {
                if (info.nestedRightButtonIcon !== false) {
                    rightContent.append(Icon((_a = info.nestedRightButtonIcon) !== null && _a !== void 0 ? _a : this.rightButtonIcon), ' ');
                }
                rightContent.append(nestedCounter, ' ', accordionIcon);
                row.container.classList.add('accordion-toggler-round');
            }
            else {
                row.title.append(' ', nestedCounter, ' ', accordionIcon);
                row.titleRow.classList.add('with-delimiter');
            }
            // * will control it myself, otherwise on mobiles it will be toggled everytime
            row.checkboxField.input.disabled = true;
            row.checkboxField.setValueSilently(this.getNestedCheckedLength(info) === info.nested.length);
            (_b = info.toggleWith) !== null && _b !== void 0 ? _b : (info.toggleWith = { checked: info.nested, unchecked: info.nested });
        }
        if (info.toggleWith || info.nestedTo) {
            const processToggleWith = info.toggleWith ? (info) => {
                const { toggleWith, nested } = info;
                const value = info.checkboxField.checked;
                const arr = value ? toggleWith.checked : toggleWith.unchecked;
                if (!arr) {
                    return;
                }
                const other = this.fields.filter((i) => arr.includes(i));
                other.forEach((info) => {
                    if (info.restrictionText) {
                        return;
                    }
                    info.checkboxField.setValueSilently(value);
                    if (info.nestedTo && !nested) {
                        this.setNestedCounter(info.nestedTo);
                    }
                    if (info.toggleWith) {
                        processToggleWith(info);
                    }
                });
                if (info.nested) {
                    this.setNestedCounter(info);
                }
            } : undefined;
            const processNestedTo = info.nestedTo ? () => {
                const length = this.getNestedCheckedLength(info.nestedTo);
                info.nestedTo.checkboxField.setValueSilently(length === info.nestedTo.nested.length);
                this.setNestedCounter(info.nestedTo, length);
            } : undefined;
            this.listenerSetter.add(info.checkboxField.input)('change', () => {
                var _a;
                processToggleWith === null || processToggleWith === void 0 ? void 0 : processToggleWith(info);
                processNestedTo === null || processNestedTo === void 0 ? void 0 : processNestedTo();
                (_a = this.onAnyChange) === null || _a === void 0 ? void 0 : _a.call(this);
            });
        }
        else if (this.onAnyChange && !info.nested) {
            this.listenerSetter.add(info.checkboxField.input)('change', () => {
                this.onAnyChange();
            });
        }
        (_c = this.onRowCreation) === null || _c === void 0 ? void 0 : _c.call(this, row, info);
        return { row, nodes };
    }
    getNestedCheckedLength(info) {
        return info.nested.reduce((acc, v) => acc + +v.checkboxField.checked, 0);
    }
    setNestedCounter(info, count = this.getNestedCheckedLength(info)) {
        if (info.setNestedCounter) {
            info.setNestedCounter(count);
            return;
        }
        info.nestedCounter.textContent = this.round ? '' + info.nested.length : `${count}/${info.nested.length}`;
    }
}
