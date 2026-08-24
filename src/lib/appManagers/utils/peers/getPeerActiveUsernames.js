export default function getPeerActiveUsernames(peer) {
    if (!peer) {
        return [];
    }
    const usernames = peer.usernames;
    if (usernames) {
        return usernames
            .filter((username) => username.pFlags.active)
            // .sort((a, b) => +!!b.pFlags.editable - +!!a.pFlags.editable)
            .map((username) => username.username);
    }
    return peer.username ? [peer.username] : [];
}
