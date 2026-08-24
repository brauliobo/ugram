var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { CLICK_EVENT_NAME } from '@helpers/dom/clickEvent';
import { getMiddleware } from '@helpers/middleware';
import noop from '@helpers/noop';
import pause from '@helpers/schedulers/pause';
import { i18n } from '@lib/langPack';
import attachFloatingButtonMenu from '@components/floatingButtonMenu';
import Icon from '@components/icon';
let submenuHelperIdSeed = 0;
export default function createSubmenuTrigger({ options, createSubmenu, direction = 'right-start' }) {
    let isDisabled = false, currentMiddleware;
    const onOpen = () => {
        if (!menuBtnOptions.element)
            return;
        currentMiddleware = getMiddleware();
        menuBtnOptions.element.addEventListener(CLICK_EVENT_NAME, (e) => {
            e.stopPropagation();
        }, true);
        menuBtnOptions.element.classList.add('submenu-trigger');
        attachFloatingButtonMenu({
            element: menuBtnOptions.element,
            direction,
            createMenu: () => __awaiter(this, void 0, void 0, function* () {
                const menu = yield createSubmenu({ middleware: currentMiddleware.get() });
                menu.classList.add('btn-menu-submenu');
                return menu;
            }),
            offset: [-5, -5],
            level: 2,
            triggerEvent: 'mouseenter',
            canOpen: () => !isDisabled,
            onClose: onClose
        });
    };
    const onClose = () => __awaiter(this, void 0, void 0, function* () {
        currentMiddleware === null || currentMiddleware === void 0 ? void 0 : currentMiddleware.destroy();
        // Prevents hover from triggering when the menu is closing
        isDisabled = true;
        yield pause(200);
        isDisabled = false;
    });
    const menuBtnOptions = Object.assign(Object.assign({}, options), { 
        // * fix langpack
        get regularText() {
            var _a;
            const content = document.createElement('span');
            content.classList.add('submenu-label');
            const text = document.createElement('span');
            text.classList.add('submenu-label-text');
            text.append((_a = options.regularText) !== null && _a !== void 0 ? _a : i18n(options.text));
            content.append(text, Icon('arrowhead'));
            return content;
        }, onClick: noop, onOpen,
        onClose, id: submenuHelperIdSeed++ });
    delete menuBtnOptions.text;
    return menuBtnOptions;
}
