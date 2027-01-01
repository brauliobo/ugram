import {i18n} from '@lib/langPack';
import {hideToast, toast} from '@components/toast';

export default function showCommunityPendingRequestUndo(options) {
  const content = document.createElement('span');
  const undo = document.createElement('a');
  undo.href = '#';
  undo.textContent = 'Undo';
  undo.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    options.onUndo();
    hideToast();
  });
  content.append(i18n(options.reject ? 'Community.RequestDeclined' : 'Community.RequestAdded'), ' ', undo);
  toast(content, options.onCommit, 3000);
}
