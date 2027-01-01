import {SearchFilterKind} from '@backend/model';

export function getSharedMediaInputFilter(filters) {
  return filters.photos && filters.videos ?
    SearchFilterKind.PHOTO_VIDEO :
    filters.photos ? SearchFilterKind.PHOTOS : SearchFilterKind.VIDEO;
}

export function getSharedMediaFilters(inputFilter) {
  return {
    photos: inputFilter !== SearchFilterKind.VIDEO,
    videos: inputFilter !== SearchFilterKind.PHOTOS
  };
}
