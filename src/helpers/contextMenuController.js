import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import findUpClassName from '@helpers/dom/findUpClassName';
import mediaSizes from '@helpers/mediaSizes';
import OverlayClickHandler from '@helpers/overlayClickHandler';
import overlayCounter from '@helpers/overlayCounter';
import pause from '@helpers/schedulers/pause';
class ContextMenuController extends OverlayClickHandler {
    constructor() {
        super('menu', true);
        this.additionalMenus = [];
        this.onMouseMove = (e) => {
            const allMenus = [
                ...[...this.additionalMenus].reverse(),
                {
                    triggerElement: undefined,
                    level: 0,
                    element: this.element,
                    close: () => this.close()
                }
            ];
            function isFartherThan(element, distance) {
                const { clientX, clientY } = e;
                const rect = element.getBoundingClientRect();
                const diffX = clientX >= rect.right ? clientX - rect.right : rect.left - clientX;
                const diffY = clientY >= rect.bottom ? clientY - rect.bottom : rect.top - clientY;
                return diffX >= distance || diffY >= distance;
            }
            for (const item of allMenus) {
                if (item.triggerElement && !isFartherThan(item.triggerElement, 40))
                    break;
                if (isFartherThan(item.element, item.level === 0 ? 100 : 40)) {
                    this.closeAndRemoveMenu(item);
                }
                else {
                    break;
                }
            }
        };
        mediaSizes.addEventListener('resize', () => {
            if (this.element) {
                this.close();
            }
            /* if(openedMenu && (openedMenu.style.top || openedMenu.style.left)) {
              const rect = openedMenu.getBoundingClientRect();
              const {innerWidth, innerHeight} = window;
      
              console.log(innerWidth, innerHeight, rect);
            } */
        });
    }
    isOpened() {
        return !!this.element;
    }
    closeAndRemoveMenu(item) {
        item.close();
        const idx = this.additionalMenus.indexOf(item);
        if (idx > -1) {
            for (let i = idx + 1; i < this.additionalMenus.length; i++) {
                this.additionalMenus[i].close();
            }
            this.additionalMenus.splice(idx);
        }
    }
    closeMenusByLevel(level) {
        this.additionalMenus.filter((menu) => menu.level >= level).forEach((item) => {
            item.close();
        });
        this.additionalMenus = this.additionalMenus.filter((menu) => menu.level < level);
    }
    close(e) {
        var _a;
        if (e && e.target.classList.contains('btn-menu')) {
            return;
        }
        if (this.element) {
            this.element.classList.remove('active');
            (_a = this.menuOpenTarget) === null || _a === void 0 ? void 0 : _a.classList.remove('menu-open');
            this.menuOpenTarget = undefined;
            if (this.element.classList.contains('night')) {
                const element = this.element;
                setTimeout(() => {
                    if (element.classList.contains('active')) {
                        return;
                    }
                    element.classList.remove('night');
                }, 400);
            }
        }
        this.additionalMenus.forEach((menu) => {
            menu.close();
        });
        this.additionalMenus = [];
        super.close();
        if (!IS_TOUCH_SUPPORTED) {
            this.realmWindow.removeEventListener('mousemove', this.onMouseMove);
        }
    }
    shouldApplyNight(triggerElement) {
        if (overlayCounter.isDarkOverlayActive)
            return true;
        const nightAncestor = triggerElement && findUpClassName(triggerElement, 'night');
        return !!nightAncestor && nightAncestor !== document.documentElement;
    }
    openBtnMenu(element, onClose, triggerElement) {
        var _a;
        if (this.shouldApplyNight(triggerElement)) {
            element.classList.add('night');
        }
        super.open(element);
        this.element.classList.add('active', 'was-open');
        this.menuOpenTarget = triggerElement !== null && triggerElement !== void 0 ? triggerElement : this.element.parentElement;
        (_a = this.menuOpenTarget) === null || _a === void 0 ? void 0 : _a.classList.add('menu-open');
        if (onClose) {
            this.addEventListener('toggle', onClose, { once: true });
        }
        if (!IS_TOUCH_SUPPORTED) {
            this.realmWindow.addEventListener('mousemove', this.onMouseMove);
        }
    }
    addAdditionalMenu(element, triggerElement, level, onClose) {
        if (!this.element)
            return;
        this.closeMenusByLevel(level);
        this.additionalMenus.push({
            element,
            triggerElement,
            level,
            close: () => {
                element.classList.remove('active');
                pause(400).then(() => element.remove());
                onClose();
            }
        });
        if (this.shouldApplyNight(triggerElement)) {
            element.classList.add('night');
        }
        element.classList.add('active', 'was-open');
        if (onClose) {
            this.addEventListener('toggle', onClose, { once: true });
        }
    }
}
const contextMenuController = new ContextMenuController();
export default contextMenuController;
