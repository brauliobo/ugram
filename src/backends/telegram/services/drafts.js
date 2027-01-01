import {createManagerService} from '../transport';

export const draftsBindings = Object.freeze({
  clearAll: ['appDraftsManager', 'clearAllDrafts'],
  get: ['appDraftsManager', 'getDraft']
});

export function createDraftsService(context) {
  return createManagerService(draftsBindings, context);
}
