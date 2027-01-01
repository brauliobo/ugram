import {createManagerService} from '../transport';

export const gifsBindings = Object.freeze({
  addRecent: ['appGifsManager', 'addRecentGif'],
  getSaved: ['appGifsManager', 'getGifs'],
  save: ['appGifsManager', 'saveGif'],
  search: ['appGifsManager', 'searchGifs']
});

export function createGifsService(context) {
  return createManagerService(gifsBindings, context);
}
