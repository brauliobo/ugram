import cancelSelection from '@helpers/dom/cancelSelection';
import { getAppWindow } from '@helpers/appWindow';
export default class SelectionSaver {
    save(input = getAppWindow().document.activeElement) {
        if (input.isContentEditable || input.tagName === 'INPUT') {
            this.input = input;
        }
        const selection = getAppWindow().getSelection();
        if (!selection.rangeCount) {
            return;
        }
        this.range = selection.getRangeAt(0);
    }
    restore(focus) {
        var _a;
        if (!this.range) {
            cancelSelection();
            return;
        }
        const selection = getAppWindow().getSelection();
        selection.removeAllRanges();
        selection.addRange(this.range);
        focus && ((_a = this.input) === null || _a === void 0 ? void 0 : _a.focus());
    }
}
