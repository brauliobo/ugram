import {createManagerService, invokeTelegramManager} from '../transport';

export const draftsBindings = Object.freeze({
  clearAll: ['appDraftsManager', 'clearAllDrafts'],
  get: ['appDraftsManager', 'getDraft']
});

export function createDraftsService(context) {
  return Object.assign(createManagerService(draftsBindings, context), {
    set({peerId, threadId, monoforumThreadId, draft, text, entities}) {
      if(text !== undefined) {
        return invokeTelegramManager('appDraftsManager', 'setDraft', [peerId, threadId, text, entities], context);
      }
      const options = {peerId, threadId, monoforumThreadId, localDraft: draft};
      return invokeTelegramManager('appDraftsManager', 'syncDraft', [options], context);
    }
  });
}
