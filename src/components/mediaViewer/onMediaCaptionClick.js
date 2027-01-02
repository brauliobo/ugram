import findUpClassName from '@helpers/dom/findUpClassName';
import findUpTag from '@helpers/dom/findUpTag';
import cancelEvent from '@helpers/dom/cancelEvent';
import onQuoteClick from '@helpers/dom/onQuoteClick';

export const onMediaCaptionClick = (caption, e) => {
  const a = findUpTag(e.target, 'A');
  const spoiler = findUpClassName(e.target, 'spoiler');
  const quoteDiv = findUpClassName(e.target, 'quote-like-collapsable');
  const isSpoilerVisible = caption.classList.contains('is-spoiler-visible');
  if(quoteDiv && !a && (!spoiler || isSpoilerVisible)) {
    if(onQuoteClick(e, quoteDiv)) {
      return;
    }
  }
  if(!a || a.classList.contains('timestamp')) {
    return;
  }
  if(a instanceof HTMLAnchorElement && (!spoiler || isSpoilerVisible)) { // close viewer if it's t.me/ redirect
    const onclick = a.getAttribute('onclick');
    if(!onclick || onclick.includes('showMaskedAlert')) {
      return;
    }
    cancelEvent(e);
    return () => {
      a.click();
    };
  }
};
