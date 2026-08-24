var __rest = (this && this.__rest) || function (s, e) {
    var t = {};
    for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
        t[p] = s[p];
    if (s != null && typeof Object.getOwnPropertySymbols === "function")
        for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
            if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
                t[p[i]] = s[p[i]];
        }
    return t;
};
import Button from '@components/buttonTsx';
import styles from '@components/emojiDropdownButton.module.scss';
import { EmoticonsDropdown } from '@components/emoticonsDropdown';
import EmojiTab from '@components/emoticonsDropdown/tabs/emoji';
import { insertRichTextAsHTML } from '@components/inputField';
import createListenerSetter from '@helpers/solid/createListenerSetter';
import { getMessageEntityForEmojiWithDocId } from '@lib/richTextProcessor/getMessageEntityFromDocIdOrEmoji';
import rootScope from '@lib/rootScope';
import { createRoot, onCleanup } from 'solid-js';
const createEmojiDropdownButton = (_a) => {
    var { class: _class, onEmoticonsDropdown } = _a, rest = __rest(_a, ["class", "onEmoticonsDropdown"]);
    return createRoot((dispose) => {
        let button;
        Button.Icon({
            icon: 'smile',
            class: _class,
            noRipple: true,
            ref: (ref) => button = ref
        });
        const { emoticonsDropdown } = useEmojiDropdown(Object.assign({ element: button }, rest));
        onEmoticonsDropdown === null || onEmoticonsDropdown === void 0 ? void 0 : onEmoticonsDropdown(emoticonsDropdown);
        return { button, dispose };
    });
};
export const useEmojiDropdown = (_a) => {
    var { inputField, onClick = inputField ? getDefaultOnClick(inputField) : undefined, element, noPacks, noSearchGroups, noRegularEmoji, canUsePremiumEmojiAlways } = _a, rest = __rest(_a, ["inputField", "onClick", "element", "noPacks", "noSearchGroups", "noRegularEmoji", "canUsePremiumEmojiAlways"]);
    const emojiTab = new EmojiTab({
        managers: rootScope.managers,
        additionalStickerViewerClass: styles.StickerViewer,
        noPacks: noPacks !== null && noPacks !== void 0 ? noPacks : !rootScope.premium,
        noSearchGroups: noSearchGroups !== null && noSearchGroups !== void 0 ? noSearchGroups : !rootScope.premium,
        noRegularEmoji,
        onClick: onClick,
        canUsePremiumEmojiAlways
    });
    const emoticonsDropdown = new EmoticonsDropdown(Object.assign({ tabsToRender: [emojiTab] }, rest));
    emoticonsDropdown.attachButtonListener(element, createListenerSetter());
    emoticonsDropdown.getElement().classList.add(styles.EmoticonsDropdown);
    emoticonsDropdown.setTextColor('primary-text-color');
    onCleanup(() => {
        emoticonsDropdown === null || emoticonsDropdown === void 0 ? void 0 : emoticonsDropdown.hideAndDestroy();
    });
    return {
        emojiTab,
        emoticonsDropdown
    };
};
const getDefaultOnClick = (inputField) => (emoji) => {
    const entity = getMessageEntityForEmojiWithDocId({
        docId: emoji.docId,
        emoji: emoji.emoji
    });
    insertRichTextAsHTML(inputField.input, emoji.emoji, entity ? [entity] : undefined);
};
export default createEmojiDropdownButton;
