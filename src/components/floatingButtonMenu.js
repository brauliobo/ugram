var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import contextMenuController from '@helpers/contextMenuController';
import { getOverlayRoot } from '@helpers/appWindow';
import { positionFloatingMenu } from '@helpers/positionMenu';
import { doubleRaf } from '@helpers/schedulers';
export default function attachFloatingButtonMenu({ element, triggerEvent, direction, level, offset = [0, 0], createMenu, canOpen = () => true, onClose: onCloseArg }) {
    let opened = false;
    let hovered = false;
    let requestId = 0;
    const listener = () => void (() => __awaiter(this, void 0, void 0, function* () {
        hovered = true;
        if (opened || !canOpen())
            return;
        const currentRequestId = ++requestId;
        const triggerBcr = element.getBoundingClientRect();
        let menu;
        try {
            menu = yield createMenu();
        }
        catch (_a) { }
        if (!menu ||
            opened ||
            currentRequestId !== requestId ||
            !hovered ||
            !canOpen()) {
            return;
        }
        opened = true;
        const onClose = () => __awaiter(this, void 0, void 0, function* () {
            opened = false;
            onCloseArg === null || onCloseArg === void 0 ? void 0 : onCloseArg();
        });
        getOverlayRoot().append(menu);
        positionFloatingMenu(triggerBcr, menu, direction, offset);
        yield doubleRaf();
        contextMenuController.addAdditionalMenu(menu, element, level, onClose);
    }))();
    const onMouseLeave = () => {
        hovered = false;
        ++requestId;
    };
    element.addEventListener(triggerEvent, listener);
    if (triggerEvent === 'mouseenter') {
        element.addEventListener('mouseleave', onMouseLeave);
    }
    return () => {
        element.removeEventListener(triggerEvent, listener);
        element.removeEventListener('mouseleave', onMouseLeave);
    };
}
