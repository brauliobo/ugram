import IS_EMOJI_SUPPORTED from '@environment/emojiSupport';
const EMOJI_VERSIONS_SUPPORTED = {};
// Thanks to WebZ for the detect
function isEmojiSupported(emoji) {
    const ALLOWABLE_CALCULATION_ERROR_SIZE = 5;
    const inlineEl = document.createElement('span');
    inlineEl.classList.add('emoji');
    document.body.appendChild(inlineEl);
    inlineEl.innerText = emoji; // Emoji from 14.0 version
    const newEmojiWidth = inlineEl.offsetWidth;
    inlineEl.innerText = '❤️'; // Emoji from 1.0 version
    const legacyEmojiWidth = inlineEl.offsetWidth;
    document.body.removeChild(inlineEl);
    return Math.abs(newEmojiWidth - legacyEmojiWidth) < ALLOWABLE_CALCULATION_ERROR_SIZE;
}
if (IS_EMOJI_SUPPORTED) {
    EMOJI_VERSIONS_SUPPORTED[''] = true;
    const a = {
        '14': '🫱🏻',
        '15': '🫨',
        '15.1': '🙂‍↔️',
        '16': '🫩'
    };
    Object.entries(a).forEach(([version, emoji]) => {
        EMOJI_VERSIONS_SUPPORTED[version] = isEmojiSupported(emoji);
    });
}
export default EMOJI_VERSIONS_SUPPORTED;
