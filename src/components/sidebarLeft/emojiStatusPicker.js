export function openEmojiStatusPicker(options) {
  return import('./emojiStatusPickerImpl').then((mod) => mod.openEmojiStatusPicker(options));
}

export function openCustomEmojiPicker(anchorElement, options) {
  return import('./emojiStatusPickerImpl').then((mod) => mod.openCustomEmojiPicker(anchorElement, options));
}
