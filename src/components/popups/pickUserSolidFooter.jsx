import {createSignal} from 'solid-js';
import {render} from 'solid-js/web';
import FoldersTabs from '@components/foldersTabs';

// `footer` is part of showPickUserPopup's public API and historically returns
// Solid JSX. Keep that compatibility edge isolated while Vue owns the popup,
// lifecycle, focus management, and native controls.
export function mountPickUserSolidFooter(target, footer, initialMode) {
  const [multiSelect, setMultiSelect] = createSignal(initialMode);
  const dispose = render(() => footer({multiSelect}), target);
  return {dispose, setMultiSelect};
}

export function mountPickUserFolderTabs(target, props) {
  return render(() => FoldersTabs(props), target);
}
