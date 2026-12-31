import {createManagerService} from '../transport';

export const aiBindings = Object.freeze({
  composeMessageWithAi: ['aiTonesManager', 'composeMessageWithAi'],
  createTone: ['aiTonesManager', 'createTone'],
  deleteTone: ['aiTonesManager', 'deleteTone'],
  editTone: ['aiTonesManager', 'editTone'],
  fetchExample: ['aiTonesManager', 'fetchExample'],
  getToneBySlug: ['aiTonesManager', 'getToneBySlug'],
  getTones: ['aiTonesManager', 'getTones'],
  removeSavedTone: ['aiTonesManager', 'removeSavedTone'],
  saveTone: ['aiTonesManager', 'saveTone']
});

export function createAiService(context) {
  return createManagerService(aiBindings, context);
}
