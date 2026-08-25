import cancelEvent from '@helpers/dom/cancelEvent';
import clamp from '@helpers/number/clamp';
import contextMenuController from '@helpers/contextMenuController';
import {getOverlayRoot} from '@helpers/appWindow';
import {attachClickEvent} from '@helpers/dom/clickEvent';
function createEmojiTonePickerButton(options) {
    const button = options.document.createElement('button');
    const emojiElement = options.renderEmoji(options.emoji);
    emojiElement.classList.add('emoji-tone-picker-emoji');
    button.className = 'btn-icon emoji-tone-picker-button';
    button.classList.toggle('active', options.selected);
    button.type = 'button';
    button.ariaLabel = options.emoji;
    button.ariaPressed = String(options.selected);
    button.append(emojiElement);
    const detachClickEvent = attachClickEvent(button, (event) => {
        cancelEvent(event);
        options.onSelect(options.tone);
        contextMenuController.close();
    });
    return {button, detachClickEvent};
}
function createEmojiTonePicker(options) {
    const container = options.document.createElement('div');
    const wrapper = options.document.createElement('div');
    const tools = options.document.createElement('div');
    const detachClickEvents = [];
    container.className = 'markup-tooltip emoji-tone-picker z-depth-1 no-transition';
    wrapper.className = 'markup-tooltip-wrapper';
    tools.className = 'markup-tooltip-tools markup-tooltip-tools-regular';
    options.variants.forEach((emoji, tone) => {
        if(tone === 1) {
            const delimiter = options.document.createElement('span');
            delimiter.className = 'markup-tooltip-delimiter';
            tools.append(delimiter);
        }
        const {button, detachClickEvent} = createEmojiTonePickerButton({
            emoji,
            tone,
            selected: tone === options.selectedTone,
            document: options.document,
            renderEmoji: options.renderEmoji,
            onSelect: options.onSelect
        });
        detachClickEvents.push(detachClickEvent);
        tools.append(button);
    });
    wrapper.append(tools);
    container.append(wrapper);
    return {
        container,
        dispose() {
            detachClickEvents.forEach((detachClickEvent) => detachClickEvent());
            container.remove();
        }
    };
}
export default function showEmojiTonePicker({event, variants, selectedTone, renderEmoji, onSelect}) {
    cancelEvent(event);
    const overlayRoot = getOverlayRoot();
    const doc = overlayRoot.ownerDocument;
    const {container, dispose} = createEmojiTonePicker({
        variants,
        selectedTone,
        document: doc,
        renderEmoji,
        onSelect
    });
    overlayRoot.append(container);
    let cleanupTimeout;
    return {
        show: (target) => {
            const overlayRect = overlayRoot.getBoundingClientRect();
            const targetRect = target.getBoundingClientRect();
            const menuRect = container.getBoundingClientRect();
            const viewWidth = overlayRect.width || doc.defaultView.innerWidth;
            const viewHeight = overlayRect.height || doc.defaultView.innerHeight;
            const margin = 8;
            const left = clamp(targetRect.left - overlayRect.left + (targetRect.width - menuRect.width) / 2, margin, Math.max(margin, viewWidth - menuRect.width - margin));
            const above = targetRect.top - overlayRect.top - menuRect.height - margin;
            const below = targetRect.bottom - overlayRect.top + margin;
            const top = above >= margin ?
                above :
                clamp(below, margin, Math.max(margin, viewHeight - menuRect.height - margin));
            container.style.transform = `translate3d(${left}px, ${top}px, 0)`;
            void container.offsetLeft;
            container.classList.remove('no-transition');
            container.classList.add('is-visible');
        },
        cleanup: () => {
            if(cleanupTimeout) {
                return;
            }
            container.classList.remove('is-visible');
            cleanupTimeout = doc.defaultView.setTimeout(() => {
                dispose();
            }, 200);
        }
    };
}
