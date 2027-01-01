import {pauseMedia} from '@helpers/dom/safePlay';
export default function clearMediaElementSource(element) {
    const isMedia = element.tagName === 'AUDIO' || element.tagName === 'VIDEO';
    const media = element;
    if (isMedia) {
        pauseMedia(media);
        media.srcObject = null;
        // Assign through the property before removing the attribute. createVideo
        // installs a setter here to release stream/* bookkeeping.
        media.src = '';
    }
    element.removeAttribute('src');
    if (isMedia) {
        try {
            media.load();
        }
        catch (_b) { }
    }
}
