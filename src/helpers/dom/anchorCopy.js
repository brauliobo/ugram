import { toastNew } from '@components/toast';
import { copyTextToClipboard } from '@helpers/clipboard';
import cancelEvent from '@helpers/dom/cancelEvent';
import { attachClickEvent } from '@helpers/dom/clickEvent';
const T_ME = 'https://t.me/';
export default function anchorCopy(options = {}) {
    const anchor = document.createElement('a');
    anchor.classList.add('anchor-copy');
    let copyWhat, copyText = 'LinkCopied';
    if (options.mePath) {
        const href = T_ME + options.mePath;
        copyWhat = anchor.href = anchor.innerText = href;
    }
    if (options.username) {
        const href = T_ME + options.username;
        anchor.href = href;
        copyWhat = anchor.innerText = '@' + options.username;
        copyText = 'UsernameCopied';
    }
    attachClickEvent(anchor, (e) => {
        cancelEvent(e);
        copyTextToClipboard(copyWhat !== null && copyWhat !== void 0 ? copyWhat : anchor.href);
        toastNew({ langPackKey: copyText });
    });
    return anchor;
}
