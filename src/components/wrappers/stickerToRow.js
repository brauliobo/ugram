import wrapSticker from '@components/wrappers/sticker';
export default function wrapStickerToRow({ doc, row, size, managers }) {
    const previousMedia = row.media;
    const media = row.createMedia('small');
    if (previousMedia) {
        media.classList.add('hide');
    }
    const loadPromises = previousMedia ? [] : undefined;
    const _size = size === 'small' ? 32 : 48;
    const result = wrapSticker({
        div: media,
        doc: doc,
        width: _size,
        height: _size,
        loadPromises,
        managers
    }).then(({ render }) => render);
    loadPromises && Promise.all(loadPromises).then(() => {
        media.classList.remove('hide');
        previousMedia.remove();
    });
    return result;
}
