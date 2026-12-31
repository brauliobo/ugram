import {copyTextToClipboard as copyViaClipboard} from '@helpers/clipboard';
import {formatSystemDate} from '@helpers/date';
import {composeShareText} from '@/ugram/multimodal/constants';
import multimodalController from '@/ugram/multimodal/controller';

export function formatRelativeTime(timestamp) {
  if(!timestamp) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if(diffSec < 60) return 'just now';
  if(diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if(diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return formatSystemDate(timestamp);
}

export function deliverShareItem(itemId, target, options) {
  void multimodalController.deliver(itemId, target, options);
}

export function copyShareItem(item) {
  const combined = composeShareText(item.text, item.url);
  if(!combined) {
    multimodalController.showToast('Copy unavailable');
    return;
  }
  void copyViaClipboard(combined, undefined, {rethrow: true}).then(
    () => multimodalController.showToast('Copied to clipboard'),
    () => multimodalController.showToast('Copy unavailable')
  );
}
