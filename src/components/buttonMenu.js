var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
        function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import flatten from '@helpers/array/flatten';
import contextMenuController from '@helpers/contextMenuController';
import cancelEvent from '@helpers/dom/cancelEvent';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import findUpClassName from '@helpers/dom/findUpClassName';
import setInnerHTML from '@helpers/dom/setInnerHTML';
import {_i18n, i18n} from '@lib/langPack';
import CheckboxField from '@components/checkboxField';
import {IS_MOBILE} from '@environment/userAgent';
import ripple from '@components/ripple';
import Icon from '@components/icon';
import RadioForm from '@components/radioForm';
import wrapAttachBotIcon from '@components/wrappers/attachBotIcon';
import {avatarNew} from '@components/avatarNew';
import {putPreloader} from '@components/putPreloader';
import {getMiddleware} from '@helpers/middleware';
export function setButtonMenuItemLoading(options, loading, element = options.element) {
    const iconElement = element === null || element === void 0 ? void 0 : element.querySelector('.btn-menu-item-icon:not(.btn-menu-item-icon-right)');
    if(!element || !iconElement) {
        return;
    }
    element.classList.toggle('is-loading', loading);
    const preloader = iconElement.querySelector('.btn-menu-item-preloader');
    if(loading && !preloader) {
        const newPreloader = putPreloader(undefined, true);
        newPreloader.classList.add('btn-menu-item-preloader');
        iconElement.append(newPreloader);
    }
    else if(!loading) {
        preloader === null || preloader === void 0 ? void 0 : preloader.remove();
    }
}
export function ButtonMenuItem(options) {
    if(options.element)
        return [options.separator, options.element].filter(Boolean);
    const {icon, iconDoc, iconElement, avatarInfo, className, text, onClick, checkboxField, noCheckboxClickListener, emptyIcon} = options;
    const el = document.createElement('div');
    const iconSplitted = icon === null || icon === void 0 ? void 0 : icon.split(' ');
    el.className = 'btn-menu-item rp-overflow' +
        ((iconSplitted === null || iconSplitted === void 0 ? void 0 : iconSplitted.length) > 1 ? ' ' + iconSplitted.slice(1).join(' ') : '') +
        (className ? ' ' + className : '') +
        (options.danger ? ' danger' : '');
    if(IS_MOBILE) {
        ripple(el);
    }
    if(iconElement) {
        iconElement.classList.add('btn-menu-item-icon');
        el.append(iconElement);
    }
    else if(iconSplitted) {
        el.append(Icon(iconSplitted[0], 'btn-menu-item-icon'));
    }
    else if(emptyIcon) {
        const iconPlaceholder = document.createElement('span');
        iconPlaceholder.classList.add('btn-menu-item-icon');
        el.append(iconPlaceholder);
    }
    let textElement = options.textElement;
    if(!textElement) {
        textElement = options.textElement = text ? i18n(text, options.textArgs) : document.createElement('span');
        if(options.regularText) {
            setInnerHTML(textElement, options.regularText);
            textElement.dir = '';
        }
    }
    if(iconDoc) {
        const iconElement = document.createElement('span');
        iconElement.classList.add('btn-menu-item-icon');
        el.append(iconElement);
        const isMobile = () => document.documentElement.classList.contains('is-mobile');
        options.loadPromise = wrapAttachBotIcon({
            doc: iconDoc,
            element: iconElement,
            size: 24,
            textColor: () => isMobile() ? 'secondary-text-color' : 'primary-text-color',
            strokeWidth: () => isMobile() ? .625 : .375
        });
    }
    if(avatarInfo) {
        const middleware = getMiddleware();
        options.dispose = () => middleware.destroy();
        const avatar = avatarNew(Object.assign({size: /* avatarInfo.active ? 22 :  */ 24}, avatarInfo, {middleware}));
        const avatarElement = avatar.element || avatar.node;
        avatarElement.classList.add('btn-menu-item-icon', 'is-external', 'btn-menu-item-avatar');
        if(avatarInfo.active) {
            avatarElement.classList.add('active');
        }
        el.append(avatarElement);
    }
    textElement.classList.add('btn-menu-item-text');
    el.append(textElement);
    if(options.new) {
        const badge = document.createElement('span');
        badge.classList.add('btn-menu-item-badge');
        _i18n(badge, 'New');
        el.append(badge);
    }
    const keepOpen = !!checkboxField || !!options.keepOpen;
    // * cancel mobile keyboard close
    onClick && attachClickEvent(el, /* CLICK_EVENT_NAME !== 'click' || keepOpen ? */ /* async */ (e) => {
        var _a;
        cancelEvent(e);
        const menu = findUpClassName(e.target, 'btn-menu');
        if(menu && !menu.classList.contains('active')) {
            return;
        }
        // let closed = false;
        // if(!keepOpen && !options.checkForClose) {
        //   closed = true;
        //   contextMenuController.close();
        // }
        // wait for closing animation
        // if(options.waitForAnimation && rootScope.settings.animationsEnabled && !options.checkForClose) {
        //   await pause(125);
        // }
        onClick(e);
        if(((_a = options.checkForClose) === null || _a === void 0 ? void 0 : _a.call(options)) === false) {
            return;
        }
        if(!keepOpen /*  && !closed */) {
            contextMenuController.close();
        }
        if(checkboxField && !noCheckboxClickListener /*  && result !== false */) {
            checkboxField.checked = checkboxField.input.type === 'radio' ? true : !checkboxField.checked;
        }
    } /*  : onClick */, options.options);
    if(checkboxField) {
        el.append(checkboxField.label);
        el.classList.add('has-checkbox');
    }
    if(options.separator === true || options.separatorDown) {
        options.separator = document.createElement('hr');
    }
    if(options.secondary) {
        el.classList.add('is-secondary');
        options.multiline = true;
    }
    if(options.multiline) {
        el.classList.add('is-multiline');
    }
    if(options.inner) {
        el.append(Icon('next', 'btn-menu-item-icon', 'btn-menu-item-icon-right'));
        el.classList.add('has-inner');
        el.inner = options.inner;
    }
    const ret = [options.element = el];
    if(options.separator) {
        ret[options.separatorDown ? 'push' : 'unshift'](options.separator);
    }
    return ret.filter(Boolean);
}
export function ButtonMenuSync({listenerSetter, buttons, radioGroups}) {
    const el = document.createElement('div');
    el.classList.add('btn-menu');
    if(radioGroups) {
        buttons.forEach((b) => {
            var _a;
            if(!b.radioGroup) {
                return;
            }
            (_a = b.checkboxField) !== null && _a !== void 0 ? _a : (b.checkboxField = new CheckboxField());
        });
    }
    if(listenerSetter) {
        buttons.forEach((b) => {
            var _a;
            ((_a = b.options) !== null && _a !== void 0 ? _a : (b.options = {})).listenerSetter = listenerSetter;
        });
    }
    const items = buttons.map(ButtonMenuItem);
    el.append(...flatten(items));
    if(radioGroups) {
        radioGroups.forEach((group) => {
            const elements = buttons.filter((button) => button.radioGroup === group.name);
            const hr = document.createElement('hr');
            elements[0].element.replaceWith(hr);
            const container = RadioForm(elements.map((e, idx) => {
                const input = e.checkboxField.input;
                input.type = 'radio';
                input.name = group.name;
                input.value = '' + +(idx === group.checked);
                input.checked = idx === group.checked;
                return {
                    container: e.element,
                    input: e.checkboxField.input
                };
            }), group.onChange);
            hr.before(container);
            container.append(hr);
        });
    }
    return el;
}
export default function ButtonMenu(options) {
    return __awaiter(this, void 0, void 0, function* () {
        const el = ButtonMenuSync(options);
        yield Promise.all(options.buttons.map(({loadPromise}) => loadPromise));
        return el;
    });
}
