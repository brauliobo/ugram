import { copyTextToClipboard } from '@helpers/clipboard';
export default function copyFromElement(element) {
    copyTextToClipboard(element.textContent);
}
