import Icon from '@components/icon';
import { getElectronHelpers } from '@helpers/electronHelpers';
const WINDOW_ACTIONS = {
    close: 'close',
    minimize: 'minimize',
    maximize: 'toggleMaximize'
};
const WINDOW_ACTION_ICONS = {
    close: 'close',
    minimize: 'minus',
    maximize: 'expand'
};
const NON_DARWIN_WINDOW_ACTION_ORDER = [
    'minimize',
    'maximize',
    'close'
];
export default function installElectronWindowShell() {
    var _a, _b;
    const controls = (_a = getElectronHelpers()) === null || _a === void 0 ? void 0 : _a.windowControls;
    if (!(controls === null || controls === void 0 ? void 0 : controls.isCustomWindow)) {
        return false;
    }
    const controlsElement = document.getElementById('ugram-window-controls');
    if (!(controlsElement instanceof HTMLElement)) {
        return false;
    }
    if (controlsElement.dataset.ugramShellReady === 'true') {
        return true;
    }
    controlsElement.hidden = false;
    document.documentElement.classList.add('is-ugram-electron-custom-shell');
    controlsElement.dataset.ugramWindowPlatform = controls.platform;
    NON_DARWIN_WINDOW_ACTION_ORDER.forEach((action) => {
        const button = controlsElement.querySelector(`[data-ugram-window-action="${action}"]`);
        if (button) {
            controlsElement.append(button);
        }
    });
    Object.keys(WINDOW_ACTIONS).forEach((action) => {
        const button = controlsElement.querySelector(`[data-ugram-window-action="${action}"]`);
        if (!button) {
            return;
        }
        button.replaceChildren(Icon(WINDOW_ACTION_ICONS[action]));
        button.addEventListener('click', () => controls[WINDOW_ACTIONS[action]]());
    });
    const dragRegion = (_b = controlsElement.parentElement) === null || _b === void 0 ? void 0 : _b.querySelector('[data-ugram-window-drag-region]');
    dragRegion === null || dragRegion === void 0 ? void 0 : dragRegion.addEventListener('dblclick', () => controls.toggleMaximize());
    controlsElement.dataset.ugramShellReady = 'true';
    return true;
}
