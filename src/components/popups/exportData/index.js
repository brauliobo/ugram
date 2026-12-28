import ExportDataPopupContent from '@components/popups/exportData/ExportDataPopup.vue';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';

export {ExportDataPopupContent as ExportDataPopup};

export function showExportDataPopup(options = {}) {
  const title = options.title || (
    options.threadId ?
      'Export Topic History' :
      options.peerId ?
        'Export Chat History' :
        'Export Telegram Data'
  );
  const popup = createVuePopup({
    bodyComponent: ExportDataPopupContent,
    bodyProps: {
      scope: options.scope,
      peerId: options.peerId,
      peerTitle: options.peerTitle,
      threadId: options.threadId,
      topicTitle: options.topicTitle,
      managers: options.managers,
      onClose: () => popup.hide()
    },
    className: 'export-data-popup-shell',
    closable: true,
    managers: options.managers,
    showAvatar: false,
    testId: options.testId || 'export-data-popup-shell',
    title
  });
  popup.show();
  return popup;
}

export default showExportDataPopup;
