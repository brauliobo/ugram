import {openAiEditorPopupSolidBoundary} from './solidBoundary';

/**
 * Framework-neutral composer contract. The legacy renderer is isolated behind
 * solidBoundary.js until the complete tone/result/send subtree can move as one.
 */
export function openAiEditorPopup(options) {
  return openAiEditorPopupSolidBoundary(options);
}
