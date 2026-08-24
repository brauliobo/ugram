import animateSomethingWithScroll from '@helpers/animateSomethingWithScroll';
import cancelEvent from '@helpers/dom/cancelEvent';
import liteMode from '@helpers/liteMode';
import pause from '@helpers/schedulers/pause';
export default function onQuoteClick(e, quoteDiv, scrollable, createScrollSaver) {
    const isTruncated = quoteDiv.classList.contains('is-truncated');
    const isExpanded = quoteDiv.classList.contains('is-expanded');
    const isGood = isTruncated || isExpanded;
    if (isGood && quoteDiv.ownerDocument.defaultView.getSelection().isCollapsed) {
        cancelEvent(e);
        if (createScrollSaver) {
            const hasAnimations = liteMode.isAvailable('animations');
            if (hasAnimations) {
                quoteDiv.ignoreQuoteResize = Infinity;
            }
            const scrollSaver = createScrollSaver();
            scrollSaver.save();
            let onTransitionEnd;
            const animationPromise = hasAnimations ? Promise.race([
                pause(1000).then(() => {
                    quoteDiv.removeEventListener('transitionend', onTransitionEnd);
                }),
                new Promise((resolve) => {
                    onTransitionEnd = (e) => {
                        if (e.target === quoteDiv) {
                            resolve();
                            delete quoteDiv.ignoreQuoteResize;
                        }
                    };
                    quoteDiv.addEventListener('transitionend', onTransitionEnd, { once: true });
                })
            ]) : Promise.resolve();
            animateSomethingWithScroll(animationPromise, scrollable, scrollSaver);
        }
        quoteDiv.classList.toggle('is-expanded');
        quoteDiv.classList.toggle('is-truncated', isExpanded);
        return true;
    }
    return false;
}
