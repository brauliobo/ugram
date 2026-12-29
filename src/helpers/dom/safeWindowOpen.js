import setBlankToAnchor from '@lib/richTextProcessor/setBlankToAnchor';
import isSuspiciousUrl from '@helpers/string/isSuspiciousUrl';
import {getPlatformShell} from '@/ugram/platform';

export default function safeWindowOpen(url) {
  // every external url opened without an anchor of its own passes through here — inline keyboard
  // buttons, story links, web app events — so a lookalike host is caught in one place. the alert
  // is reached through the global the anchor listeners register, keeping this leaf helper free of
  // the popup's imports; before the app registers it there is nothing to confirm with
  const showMaskedAlert = window.showMaskedAlert;
  if(showMaskedAlert && isSuspiciousUrl(url)) {
    const anchor = setBlankToAnchor(document.createElement('a'));
    anchor.href = url; // the alert prints `anchor.href`, i.e. the punycode form of the host
    showMaskedAlert(anchor);
    return;
  }
  getPlatformShell().openExternal?.(url);
}
