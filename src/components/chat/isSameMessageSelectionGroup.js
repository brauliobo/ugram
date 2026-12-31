import backend from '@backend';
export function getMessageSelectionGroup(selectedMids) {
    for (const mids of selectedMids.values()) {
        const mid = mids.values().next().value;
        if (mid !== undefined) {
            return backend.model.message.isEphemeralId(mid);
        }
    }
}
export default function isSameMessageSelectionGroup(selectedMids, isEphemeral) {
    const selectionGroup = getMessageSelectionGroup(selectedMids);
    return selectionGroup === undefined || selectionGroup === isEphemeral;
}
