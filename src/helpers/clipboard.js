var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { getAppWindow } from '@helpers/appWindow';
function getClipboardContext(appWindow = getAppWindow()) {
    const ClipboardItemConstructor = appWindow.ClipboardItem;
    const clipboard = appWindow.navigator.clipboard;
    return { ClipboardItemConstructor, clipboard };
}
export function canWriteClipboardItem(mimeType, appWindow = getAppWindow()) {
    const { ClipboardItemConstructor, clipboard } = getClipboardContext(appWindow);
    return !!(ClipboardItemConstructor &&
        (clipboard === null || clipboard === void 0 ? void 0 : clipboard.write) &&
        (!ClipboardItemConstructor.supports || ClipboardItemConstructor.supports(mimeType)));
}
export function writeClipboardItem(data, appWindow = getAppWindow()) {
    const { ClipboardItemConstructor, clipboard } = getClipboardContext(appWindow);
    if (!ClipboardItemConstructor || !(clipboard === null || clipboard === void 0 ? void 0 : clipboard.write)) {
        throw new Error('Clipboard item writing is not supported');
    }
    return clipboard.write([new ClipboardItemConstructor(data)]);
}
// https://stackoverflow.com/a/30810322
function fallbackCopyTextToClipboard(text, html, options, appWindow = getAppWindow()) {
    const { document } = appWindow;
    const textArea = document.createElement(html ? 'div' : 'textarea');
    if (html) {
        textArea.tabIndex = 0;
        textArea.contentEditable = 'true';
        textArea.innerHTML = html;
    }
    else {
        textArea.value = text;
    }
    // Avoid scrolling to bottom
    textArea.style.top = '0';
    textArea.style.left = '0';
    textArea.style.position = 'fixed';
    document.body.appendChild(textArea);
    textArea.focus();
    if (html) {
        const selection = appWindow.getSelection();
        selection.removeAllRanges();
        const range = document.createRange();
        range.setStartBefore(textArea.firstChild);
        range.setEndAfter(textArea.lastChild);
        selection.addRange(range);
    }
    else {
        textArea.select();
    }
    try {
        document.execCommand('copy');
        appWindow.getSelection().removeAllRanges();
    }
    catch (err) {
        console.error('unable to copy', err);
        if (options === null || options === void 0 ? void 0 : options.rethrow) {
            throw err;
        }
    }
    finally {
        document.body.removeChild(textArea);
    }
}
export function copyTextToClipboard(text, html, options) {
    return __awaiter(this, void 0, void 0, function* () {
        const appWindow = getAppWindow();
        const BlobConstructor = appWindow.Blob;
        if (!appWindow.navigator.clipboard) {
            fallbackCopyTextToClipboard(text, undefined, options, appWindow);
            return;
        }
        try {
            if (!html) {
                yield appWindow.navigator.clipboard.writeText(text);
                return;
            }
            yield writeClipboardItem({
                'text/plain': new BlobConstructor([text], { type: 'text/plain' }),
                'text/html': new BlobConstructor([html], { type: 'text/html' })
            }, appWindow);
        }
        catch (err) {
            console.error('clipboard error', err);
            // The fallback will rethrow if it also fails and the caller opted in
            fallbackCopyTextToClipboard(text, html, options, appWindow);
        }
    });
}
