import { MOUNT_CLASS_TO } from '@config/debug';
import { IS_WORKER } from '@helpers/context';
import createUnifiedSignal from '@helpers/solid/createUnifiedSignal';
import { getAppWindow, onAppWindowChange } from '@helpers/appWindow';
export class WindowSize {
    constructor() {
        if (IS_WORKER) {
            return;
        }
        this._width = createUnifiedSignal();
        this._height = createUnifiedSignal();
        this.set = () => this.setDimensions();
        // Bind to the active app window (the tab, or the Document PiP window while the client is popped
        // out). Re-bind when it flips so resize events and dimensions come from whichever window the app
        // currently lives in.
        this.bindViewport(getAppWindow());
        onAppWindowChange((win) => this.bindViewport(win));
    }
    bindViewport(win) {
        var _a;
        (_a = this.viewport) === null || _a === void 0 ? void 0 : _a.removeEventListener('resize', this.set);
        this.viewport = /* 'visualViewport' in win ? win.visualViewport :  */ win;
        this.viewport.addEventListener('resize', this.set);
        this.set();
    }
    setDimensions() {
        const w = this.viewport;
        this._width(w.width || w.innerWidth);
        this._height(w.height || w.innerHeight);
    }
    get width() {
        return this._width();
    }
    get height() {
        return this._height();
    }
}
const windowSize = new WindowSize();
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.windowSize = windowSize);
export default windowSize;
