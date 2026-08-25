export function buildMessageShotFilename(peerId, mid) {
    return `ugram-message-${peerId}-${mid}.png`;
}
function loadImage(src) {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = src;
    });
}
export async function renderElementToPngBlob(element) {
    const rect = element.getBoundingClientRect();
    const width = Math.max(1, Math.ceil(rect.width));
    const height = Math.max(1, Math.ceil(rect.height));
    const clone = element.cloneNode(true);
    clone.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
    clone.style.margin = '0';
    clone.style.transform = 'none';
    const serialized = new XMLSerializer().serializeToString(clone);
    const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <foreignObject width="100%" height="100%">${serialized}</foreignObject>
</svg>`;
    const url = URL.createObjectURL(new Blob([svg], {type: 'image/svg+xml;charset=utf-8'}));
    try {
        const image = await loadImage(url);
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        if(!context) {
            throw new Error('Failed to create message shot canvas');
        }
        context.drawImage(image, 0, 0);
        return await new Promise((resolve, reject) => {
            canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Failed to render message shot')), 'image/png');
        });
    }
    finally {
        URL.revokeObjectURL(url);
    }
}
export async function copyMessageShot(element) {
    var _a;
    const blob = await renderElementToPngBlob(element);
    const ClipboardItemCtor = window.ClipboardItem;
    if(!((_a = navigator.clipboard) === null || _a === void 0 ? void 0 : _a.write) || !ClipboardItemCtor) {
        throw new Error('Image clipboard is not available');
    }
    await navigator.clipboard.write([new ClipboardItemCtor({[blob.type]: blob})]);
}
export async function downloadMessageShot(element, filename) {
    const blob = await renderElementToPngBlob(element);
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    requestAnimationFrame(() => URL.revokeObjectURL(url));
}
