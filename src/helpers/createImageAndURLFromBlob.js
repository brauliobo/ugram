import { createObjectURL, revokeObjectURL } from '@helpers/objectUrl';
export async function createImageAndURLFromBlob(blob) {
    const url = createObjectURL(blob);
    const img = new Image();
    img.src = url;
    try {
        await img.decode();
        return { ok: true, url, img };
    }
    catch (_a) {
        revokeObjectURL(url);
        return { ok: false };
    }
}
