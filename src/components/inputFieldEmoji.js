import getRichValueWithCaret from '@helpers/dom/getRichValueWithCaret';
import deepEqual from '@helpers/object/deepEqual';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import InputField from '@components/inputField';
import createEmojiDropdownButton from '@components/emojiDropdownButton';
import classNames from '@helpers/string/classNames';
import styles from '@components/inputFieldEmoji.module.scss';
import cloneDOMRect from '@helpers/dom/cloneDOMRect';
import { getAppWindow, getOverlayRoot } from '@helpers/appWindow';
import backend from '@backend';
export class InputFieldEmoji extends InputField {
    constructor(options) {
        super(Object.assign({ canWrapCustomEmojis: true }, options));
        const { button, dispose } = createEmojiDropdownButton({
            inputField: this,
            class: classNames(styles.EmojiButton, this.options.withLinebreaks && styles.multiline),
            customParentElement: getOverlayRoot,
            getOpenPosition: () => {
                if (this.options.withLinebreaks) {
                    const rect = this.input.getBoundingClientRect();
                    const cloned = cloneDOMRect(rect);
                    cloned.top += rect.height;
                    if (cloned.top + 420 > getAppWindow().innerHeight) {
                        cloned.top = rect.top - 428;
                    }
                    cloned.left += rect.width / 2;
                    return cloned;
                }
                const rect = button.getBoundingClientRect();
                const cloned = cloneDOMRect(rect);
                cloned.left = rect.left + rect.width / 2;
                cloned.top = rect.top + rect.height / 2;
                return cloned;
            }
        });
        this.dispose = dispose;
        this.input.after(button);
    }
    cleanup() {
        this.dispose();
    }
    get richValue() {
        const { value, entities } = getRichValueWithCaret(this.input);
        return backend.model.input.textWithEntities(value, entities);
    }
    set richValue(value) {
        this.value = wrapEmojiText(value.text, false, value.entities);
    }
    setRichOriginalValue(value) {
        this.richOriginalValue = value;
        this.value = wrapEmojiText(value.text, true, value.entities);
    }
    isChanged() {
        return !deepEqual(this.richValue, this.richOriginalValue);
    }
}
