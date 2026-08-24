export function getForwardFlags(mode) {
    return {
        dropAuthor: mode === 'hideSender' || mode === 'dropCaptions',
        dropCaptions: mode === 'dropCaptions'
    };
}
