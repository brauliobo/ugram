import {createManagerService} from '../transport';

export const gifsBindings = Object.freeze({
  addRecent: ['appGifsManager', 'addRecentGif'],
  getSaved: ['appGifsManager', 'getGifs'],
  save: ['appGifsManager', 'saveGif'],
  search: [
    'appGifsManager',
    'searchGifs',
    (query, cursor) => [query, cursor],
    (result) => ({
      items: result.documents,
      nextCursor: result.nextOffset || undefined
    })
  ]
});

export function createGifsService(context) {
  return createManagerService(gifsBindings, context);
}
