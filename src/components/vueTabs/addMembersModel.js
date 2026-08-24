export function collectAddMembersSelection(selected) {
    const peerIds = [];
    const extras = new Set();
    selected.forEach((key) => {
        if (key.isPeerId())
            peerIds.push(key.toPeerId());
        else
            extras.add(key);
    });
    return { peerIds, extras };
}
export function getAddMembersInitialSelection(payload) {
    return [
        ...(payload.selectedExtras ? [...payload.selectedExtras] : []),
        ...(payload.selectedPeerIds || [])
    ];
}
