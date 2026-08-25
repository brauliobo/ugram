import {copyTextToClipboard} from '@helpers/clipboard';
import {toastNew} from '@components/toast';

export function createSharedFolderActions() {
  return {
    copyLink(url) {
      copyTextToClipboard(url);
      toastNew({langPackKey: 'LinkCopied'});
    },
    notify(langPackKey) {
      toastNew({langPackKey});
    },
    reportError(context, error) {
      console.error(context, error);
    },
    async confirmUnsaved() {
      const {default: confirmationPopup} = await import('@components/confirmationPopup');
      try {
        await confirmationPopup({
          descriptionLangKey: 'BotWebViewChangesMayNotBeSaved',
          button: {
            isDanger: true,
            langKey: 'BotWebViewCloseAnyway'
          }
        });
        return true;
      } catch {
        return false;
      }
    }
  };
}
