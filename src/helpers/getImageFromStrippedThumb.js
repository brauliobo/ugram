import { renderImageFromUrlPromise } from '@helpers/dom/renderImageFromUrl';
import getPreviewURLFromThumb from '@helpers/getPreviewURLFromThumb';
import blur from '@helpers/blur';
export default function getImageFromStrippedThumb(photo, thumb, useBlur, url = getPreviewURLFromThumb(photo, thumb, false)) {
    let element, loadPromise;
    if (!useBlur) {
        element = new Image();
        loadPromise = renderImageFromUrlPromise(element, url);
    }
    else {
        const result = blur(url, typeof (useBlur) === 'number' ? useBlur : undefined);
        element = result.canvas;
        loadPromise = result.promise;
    }
    element.classList.add('thumbnail');
    return { image: element, loadPromise };
}
