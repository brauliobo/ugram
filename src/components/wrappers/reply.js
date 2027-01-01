import { setDirection } from '@helpers/dom/setInnerHTML';
import ReplyContainer from '@components/chat/replyContainer';
import { setPeerColorToElement } from '@components/peerColors';
import ripple from '@components/ripple';
import wrapPeerColorPattern from '@components/wrappers/peerColorPattern';
export default function wrapReply(options) {
    const replyContainer = new ReplyContainer('reply');
    const fillPromise = replyContainer.fill(options).then((hasMedia) => {
        if(!replyContainer.subtitle.hasChildNodes()) {
            replyContainer.container.classList.add('reply-no-subtitle');
            replyContainer.subtitle.remove();
        }
        return hasMedia;
    });
    replyContainer.container.classList.add('quote-like', 'quote-like-hoverable', 'quote-like-border');
    setDirection(replyContainer.container);
    // replyContainer.border.classList.add('quote-like-border');
    replyContainer.border.remove();
    ripple(replyContainer.container);
    if (options.isQuote) {
        replyContainer.container.classList.add('quote-like-icon');
        replyContainer.container.classList.add('reply-multiline');
    }
    if (options.noBorder) {
        replyContainer.container.classList.remove('quote-like-border');
    }
    const { setColorPeerId } = options;
    if (setColorPeerId !== undefined) {
        setPeerColorToElement({
            peerId: setColorPeerId,
            element: replyContainer.container,
            messageHighlighting: options.useHighlightingColor,
            colorAsOut: options.colorAsOut
        });
        wrapPeerColorPattern({
            peerId: setColorPeerId,
            container: replyContainer.container,
            middleware: options.middleware,
            colorAsOut: options.colorAsOut,
            useHighlightingColor: options.useHighlightingColor,
            canvasClassName: 'reply-background-canvas',
            withCollectible: true
        });
    }
    return { container: replyContainer.container, fillPromise };
}
