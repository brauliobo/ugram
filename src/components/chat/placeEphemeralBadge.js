export function shouldRenderSenderNameWithEphemeralBadge(needName, isStandaloneMedia, isEphemeral) {
    return needName && (!isStandaloneMedia || isEphemeral);
}
export function shouldKeepSenderNameAcrossGroup(isEphemeral, isOut) {
    return isEphemeral && !isOut;
}
export default function placeEphemeralBadge(bubbleContainer, name, badgeContainer, isStandaloneMedia = false) {
    if (name === null || name === void 0 ? void 0 : name.parentElement) {
        const nextChip = Array.from(name.children).find((element) => (element.classList.contains('bubble-name-chip-container')));
        if (nextChip) {
            nextChip.before(badgeContainer);
        }
        else {
            name.append(badgeContainer);
        }
    }
    else {
        if (isStandaloneMedia) {
            badgeContainer.classList.add('floating-part', 'ephemeral-badge-standalone');
        }
        bubbleContainer.prepend(badgeContainer);
    }
}
