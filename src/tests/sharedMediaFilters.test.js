import { getSharedMediaFilters, getSharedMediaInputFilter } from '@components/sharedMediaFilters';
import { SearchFilterKind } from '@backend/model';
describe('shared media filters', () => {
    test.each([
        [{ photos: true, videos: true }, SearchFilterKind.PHOTO_VIDEO],
        [{ photos: true, videos: false }, SearchFilterKind.PHOTOS],
        [{ photos: false, videos: true }, SearchFilterKind.VIDEO]
    ])('maps selected media types to the search filter', (filters, inputFilter) => {
        expect(getSharedMediaInputFilter(filters)).toBe(inputFilter);
    });
    test.each([
        [SearchFilterKind.PHOTO_VIDEO, { photos: true, videos: true }],
        [SearchFilterKind.PHOTOS, { photos: true, videos: false }],
        [SearchFilterKind.VIDEO, { photos: false, videos: true }]
    ])('restores selected media types from the committed search filter', (inputFilter, filters) => {
        expect(getSharedMediaFilters(inputFilter)).toEqual(filters);
    });
});
