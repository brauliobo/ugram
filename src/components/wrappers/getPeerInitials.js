import wrapAbbreviation from '@lib/richTextProcessor/wrapAbbreviation';
export default function getPeerInitials(peer) {
    var _a;
    let str = '';
    if (peer) {
        str = (_a = peer.title) !== null && _a !== void 0 ? _a : [
            peer.first_name,
            peer.last_name
        ].filter(Boolean).join(' ');
    }
    return wrapAbbreviation(str);
}
