import { IS_SAFARI } from '@environment/userAgent';
export function getRtmpStreamUrl(call) {
    const base = `/rtmp/${encodeURIComponent(JSON.stringify(call))}`;
    if (IS_SAFARI)
        return `${base}?hls=playlist&t=${Date.now()}`;
    return `${base}?t=${Date.now()}`;
}
