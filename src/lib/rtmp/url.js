import { IS_SAFARI } from '@environment/userAgent';
import apiManagerProxy from '@lib/apiManagerProxy';
export function getRtmpStreamUrl(call) {
    const base = `/rtmp/${encodeURIComponent(JSON.stringify(call))}`;
    if (IS_SAFARI)
        return `${base}?hls=playlist&t=${Date.now()}`;
    return `${base}?t=${Date.now()}`;
}
export function getRtmpShareUrl(peerId) {
    var _a;
    const chat = apiManagerProxy.getChat(peerId);
    if (chat._ !== 'channel')
        throw new Error('Not a channel');
    if (chat.username || ((_a = chat.usernames) === null || _a === void 0 ? void 0 : _a.length)) {
        const username = chat.username || chat.usernames[0];
        return `https://t.me/${username}?livestream`;
    }
    return `https://t.me/c/${chat.id}?livestream`;
}
