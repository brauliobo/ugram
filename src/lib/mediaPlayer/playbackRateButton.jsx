import appMediaPlaybackController from '@components/appMediaPlaybackController';
import ButtonIcon from '@components/buttonIcon';
import cancelEvent from '@helpers/dom/cancelEvent';
import { getFullScreenElement } from '@helpers/dom/fullScreen';
import { getOverlayRoot } from '@helpers/appWindow';
import { positionMenuTrigger } from '@helpers/positionMenu';
import contextMenuController from '@helpers/contextMenuController';
import Icon from '@components/icon';
import { createPlaybackSpeedMenu, formatPlaybackSpeed, normalizePlaybackSpeed, PLAYBACK_SPEEDS } from '@components/playbackSpeedMenu';
const geometricFontMap = {
    '0': 'geometric_digit_0',
    '1': 'geometric_digit_1',
    '2': 'geometric_digit_2',
    '3': 'geometric_digit_3',
    '4': 'geometric_digit_4',
    '5': 'geometric_digit_5',
    '6': 'geometric_digit_6',
    '7': 'geometric_digit_7',
    '8': 'geometric_digit_8',
    '9': 'geometric_digit_9',
    'x': 'geometric_letter_x',
    '.': 'geometric_dot'
};
function getAdjacentRate(value, amount) {
    const current = normalizePlaybackSpeed(value);
    const index = PLAYBACK_SPEEDS.reduce((closest, speed, speedIndex) => {
        return Math.abs(speed.value - current) < Math.abs(PLAYBACK_SPEEDS[closest].value - current)
            ? speedIndex
            : closest;
    }, 0);
    const nextIndex = Math.max(0, Math.min(PLAYBACK_SPEEDS.length - 1, index + amount));
    return PLAYBACK_SPEEDS[nextIndex].value;
}
export function createPlaybackRateButton(props) {
    const button = ButtonIcon(`mediaspeed_empty ${props.skin}__button`, { noRipple: true });
    const selectedRate = { value: appMediaPlaybackController.playbackRate || 1 };
    let menuOpen = false;
    button.classList.add('btn-menu-toggle', 'playback-rate-button-menu');
    const updateButton = () => {
        var _a;
        (_a = button.querySelector('.playback-speed-icon-floating')) === null || _a === void 0 ? void 0 : _a.remove();
        const rateAsString = formatPlaybackSpeed(selectedRate.value);
        const rateElement = document.createElement('span');
        rateElement.className = 'playback-speed-icon-floating';
        rateElement.append(...rateAsString.split('').map((char) => {
            const icon = geometricFontMap[char];
            return icon ? Icon(icon, 'geometric-font-icon', `geometric-font-icon--${char}`) : undefined;
        }).filter(Boolean));
        button.append(rateElement);
    };
    const menu = createPlaybackSpeedMenu({
        getValue: () => selectedRate.value,
        onChange: (value) => {
            selectedRate.value = normalizePlaybackSpeed(value);
            appMediaPlaybackController.playbackRate = selectedRate.value;
            updateButton();
            menu.update();
        },
        onClose: closeMenu
    });
    const finishClose = () => {
        if (!menuOpen) {
            return;
        }
        menuOpen = false;
        button.classList.remove('menu-open');
        menu.element.classList.remove('active');
        menu.element.remove();
        props.onMenuToggle(false);
    };
    function closeMenu() {
        if (!menuOpen) {
            return;
        }
        contextMenuController.close();
        finishClose();
    }
    const openMenu = () => {
        if (menuOpen) {
            closeMenu();
            return;
        }
        const fullScreenElement = getFullScreenElement();
        const mountTarget = (fullScreenElement === null || fullScreenElement === void 0 ? void 0 : fullScreenElement.contains(button)) ? fullScreenElement : getOverlayRoot();
        mountTarget.append(menu.element);
        menu.element.classList.add('active');
        positionMenuTrigger(button, menu.element, 'top-right', { top: 8, bottom: 8 });
        menuOpen = true;
        menu.update();
        props.onMenuToggle(true);
        contextMenuController.openBtnMenu(menu.element, finishClose, button);
        menu.focus();
    };
    const onButtonClick = (event) => {
        cancelEvent(event);
        openMenu();
    };
    button.addEventListener('click', onButtonClick);
    const controls = {
        setPlayBackRate: (value) => {
            const next = typeof value === 'function' ? value(selectedRate.value) : value;
            selectedRate.value = next;
            updateButton();
            menu.update();
        },
        changeRateByAmount: (amount) => {
            const next = getAdjacentRate(selectedRate.value, amount);
            selectedRate.value = next;
            appMediaPlaybackController.playbackRate = next;
            updateButton();
            menu.update();
        },
        isMenuOpen: () => menuOpen
    };
    updateButton();
    return {
        element: button,
        controls,
        dispose() {
            closeMenu();
            button.removeEventListener('click', onButtonClick);
            menu.dispose();
        }
    };
}
