import { MOUNT_CLASS_TO } from '@config/debug';
export default function createElementFromMarkup(markup) {
    const div = document.createElement('div');
    div.innerHTML = markup.trim();
    return div.firstElementChild;
}
MOUNT_CLASS_TO.createElementFromMarkup = createElementFromMarkup;
