import {calculateMessageGeometry, getMessageGeometryCssVariables} from '@/ugram/ux/messageGeometry';

const LONG_MESSAGE = 'Forwarded messages keep their readable width when the sender header, nested media, caption, and a long document filename share one bubble.';
const LONG_FILENAME = 'very-long-forwarded-document-filename-that-must-remain-readable-and-ellipsize-within-the-bubble.pdf';
const LONG_SOURCE = 'Forwarded from ExtremelyLongBotIdentityWithoutNaturalBreakpointsAndWithAdditionalContext';
export function mountMessageTypographyE2E() {
    const root = document.createElement('section');
    root.className = 'chat';
    root.dataset.testid = 'message-typography-e2e';
    root.style.width = '696px';
    root.style.height = '520px';
    root.style.position = 'relative';
    root.style.setProperty('--chat-width', '696px');
    root.style.setProperty('--message-lane-width', '696px');
    root.style.setProperty('--chat-bubbles-padding', '0px');
    const geometry = calculateMessageGeometry({paneWidth: 696, screen: 'desktop'});
    Object.entries(getMessageGeometryCssVariables(geometry)).forEach(([name, value]) => root.style.setProperty(name, value));
    const viewport = document.createElement('div');
    viewport.className = 'bubbles-viewport';
    const bubbles = document.createElement('div');
    bubbles.className = 'bubbles';
    const inner = document.createElement('div');
    inner.className = 'bubbles-inner';
    const bubble = document.createElement('div');
    bubble.className = 'bubble forwarded is-out is-group-first is-group-last';
    bubble.dataset.testid = 'forwarded-message-bubble';
    const wrapper = document.createElement('div');
    wrapper.className = 'bubble-content-wrapper';
    wrapper.dataset.testid = 'forwarded-message-wrapper';
    const content = document.createElement('div');
    content.className = 'bubble-content';
    const name = document.createElement('div');
    name.className = 'name';
    name.classList.add('forwarded-header');
    const forwarded = document.createElement('span');
    forwarded.className = 'bubble-name-forwarded';
    forwarded.textContent = LONG_SOURCE;
    name.append(forwarded);
    const message = document.createElement('div');
    message.className = 'message';
    message.dataset.testid = 'forwarded-message-text';
    message.textContent = LONG_MESSAGE;
    const attachment = document.createElement('div');
    attachment.className = 'attachment';
    attachment.style.width = '420px';
    const documentWrapper = document.createElement('div');
    documentWrapper.className = 'document-wrapper';
    const documentElement = document.createElement('div');
    documentElement.className = 'document document-with-thumb';
    const documentName = document.createElement('div');
    documentName.className = 'document-name';
    documentName.dataset.testid = 'forwarded-document-name';
    documentName.textContent = LONG_FILENAME;
    documentElement.append(documentName);
    documentWrapper.append(documentElement);
    attachment.append(documentWrapper);
    content.append(name, message, attachment);
    wrapper.append(content);
    bubble.append(wrapper);
    inner.append(bubble);
    bubbles.append(inner);
    viewport.append(bubbles);
    root.append(viewport);
    document.body.append(root);
    const readMetrics = () => {
        const styles = getComputedStyle(message);
        const documentNameStyles = getComputedStyle(documentName);
        return {
            bubbleWidth: wrapper.getBoundingClientRect().width,
            contentWidth: content.getBoundingClientRect().width,
            fontSize: styles.fontSize,
            lineHeight: styles.lineHeight,
            forwardedMaxWidth: getComputedStyle(bubble).getPropertyValue('--max-width').trim(),
            documentNameFontSize: documentNameStyles.fontSize,
            documentNameOverflow: documentNameStyles.textOverflow,
            documentNameWhiteSpace: documentNameStyles.whiteSpace,
            forwardedFontSize: getComputedStyle(forwarded).fontSize,
            forwardedHeight: forwarded.getBoundingClientRect().height,
            forwardedLineHeight: getComputedStyle(forwarded).lineHeight,
            forwardedOverflow: forwarded.scrollWidth > forwarded.clientWidth
        };
    };
    window.__messageTypographyE2E = {
        metrics: readMetrics(),
        destroy() {
            root.remove();
            delete window.__messageTypographyE2E;
        }
    };
    return root;
}
