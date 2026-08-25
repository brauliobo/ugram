import isSameMessageSelectionGroup from '@components/chat/isSameMessageSelectionGroup';

export function canSelectMessageBubble(bubble, selectedMids) {
  return bubble &&
    !bubble.classList.contains('service') &&
    !bubble.classList.contains('is-error') &&
    !bubble.classList.contains('bubble-first') &&
    !bubble.classList.contains('avoid-selection') &&
    isSameMessageSelectionGroup(selectedMids, bubble.classList.contains('is-ephemeral'));
}
