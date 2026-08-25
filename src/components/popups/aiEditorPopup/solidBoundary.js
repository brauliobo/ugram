import SolidJSHotReloadGuardProvider from '@lib/solidjs/hotReloadGuardProvider';
import {openSolidAiEditorPopup} from './aiEditorPopup';

export function openAiEditorPopupSolidBoundary(options) {
  return openSolidAiEditorPopup(options, SolidJSHotReloadGuardProvider);
}
