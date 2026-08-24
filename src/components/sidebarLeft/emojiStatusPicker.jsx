var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import filterUnique from '@helpers/array/filterUnique';
import flatten from '@helpers/array/flatten';
import cloneDOMRect from '@helpers/dom/cloneDOMRect';
import { EmoticonsDropdown } from '@components/emoticonsDropdown';
import EmojiTab from '@components/emoticonsDropdown/tabs/emoji';
import Icon, { getIconContent } from '@components/icon';
import { getOverlayRoot } from '@helpers/appWindow';
const openPickers = new WeakMap();
export function openEmojiStatusPicker(options) {
    const { managers, anchorElement } = options;
    const openPicker = openPickers.get(anchorElement);
    if (openPicker) {
        openPicker.toggle(false);
        return;
    }
    const emojiTab = new EmojiTab({
        noRegularEmoji: true,
        managers: managers,
        mainSets: () => {
            const defaultStatuses = managers.appStickersManager.getLocalStickerSet('inputStickerSetEmojiDefaultStatuses')
                .then((stickerSet) => {
                return stickerSet.documents.map((doc) => doc.id);
            });
            const convertEmojiStatuses = (emojiStatuses) => {
                return emojiStatuses
                    .statuses
                    .map((status) => status.document_id)
                    .filter(Boolean);
            };
            return [
                Promise.all([
                    defaultStatuses,
                    managers.appUsersManager.getRecentEmojiStatuses().then(convertEmojiStatuses),
                    managers.appUsersManager.getDefaultEmojiStatuses().then(convertEmojiStatuses),
                    managers.appEmojiManager.getRecentEmojis('custom')
                ]).then((arrays) => {
                    return filterUnique(flatten(arrays));
                })
            ];
        },
        onClick: (emoji) => __awaiter(this, void 0, void 0, function* () {
            var _a;
            emoticonsDropdown.toggle(false);
            const noStatus = getIconContent('star') === emoji.emoji;
            let emojiStatus;
            if (noStatus) {
                emojiStatus = {
                    _: 'emojiStatusEmpty'
                };
            }
            else {
                emojiStatus = {
                    _: 'emojiStatus',
                    document_id: emoji.docId
                };
                (_a = options.onChosen) === null || _a === void 0 ? void 0 : _a.call(options);
            }
            managers.appUsersManager.updateEmojiStatus(emojiStatus);
        }),
        canHaveEmojiTimer: true
    });
    const emoticonsDropdown = new EmoticonsDropdown({
        tabsToRender: [emojiTab],
        customParentElement: getOverlayRoot,
        suppressOutClick: true,
        getOpenPosition: () => {
            const rect = anchorElement.getBoundingClientRect();
            const cloned = cloneDOMRect(rect);
            cloned.left = rect.left + rect.width / 2;
            cloned.top = rect.top + rect.height / 2;
            return cloned;
        }
    });
    const textColor = 'primary-color';
    emoticonsDropdown.setTextColor(textColor);
    openPickers.set(anchorElement, emoticonsDropdown);
    emoticonsDropdown.addEventListener('closed', () => {
        openPickers.delete(anchorElement);
        emoticonsDropdown.hideAndDestroy();
    });
    emoticonsDropdown.onButtonClick();
    emojiTab.initPromise.then(() => {
        const emojiElement = Icon('star', 'super-emoji-premium-icon');
        emojiElement.style.color = `var(--${textColor})`;
        const category = emojiTab.getCustomCategory();
        emojiTab.addEmojiToCategory({
            category,
            element: emojiElement,
            batch: false,
            prepend: true
            // active: !iconEmojiId
        });
        // if(iconEmojiId) {
        //   emojiTab.setActive({docId: iconEmojiId, emoji: ''});
        // }
    });
}
