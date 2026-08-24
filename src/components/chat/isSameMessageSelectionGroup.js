import isEphemeralMessageId from '@appManagers/utils/messageId/isEphemeralMessageId';
export function getMessageSelectionGroup(selectedMids) {
    for (const mids of selectedMids.values()) {
        const mid = mids.values().next().value;
        if (mid !== undefined) {
            return isEphemeralMessageId(mid);
        }
    }
}
export default function isSameMessageSelectionGroup(selectedMids, isEphemeral) {
    const selectionGroup = getMessageSelectionGroup(selectedMids);
    return selectionGroup === undefined || selectionGroup === isEphemeral;
}
