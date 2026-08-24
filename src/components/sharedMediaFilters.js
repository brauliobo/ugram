export function getSharedMediaInputFilter(filters) {
    return filters.photos && filters.videos ?
        'inputMessagesFilterPhotoVideo' :
        filters.photos ? 'inputMessagesFilterPhotos' : 'inputMessagesFilterVideo';
}
export function getSharedMediaFilters(inputFilter) {
    return {
        photos: inputFilter !== 'inputMessagesFilterVideo',
        videos: inputFilter !== 'inputMessagesFilterPhotos'
    };
}
