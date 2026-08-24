export default function getPeerEditableUsername(peer) {
    if (peer.username) {
        return peer.username;
    }
    const usernames = peer.usernames;
    const username = usernames === null || usernames === void 0 ? void 0 : usernames.find((username) => username.pFlags.editable);
    return username === null || username === void 0 ? void 0 : username.username;
}
