import filterUnique from '@helpers/array/filterUnique';
import flatten from '@helpers/array/flatten';
import cloneDOMRect from '@helpers/dom/cloneDOMRect';
import {EmoticonsDropdown} from '@components/emoticonsDropdown';
import EmojiTab from '@components/emoticonsDropdown/tabs/emoji';
import Icon, {getIconContent} from '@components/icon';
import {getOverlayRoot} from '@helpers/appWindow';
const openPickers = new WeakMap();
export function openEmojiStatusPicker(options) {
    const {managers, anchorElement, peerId} = options;
    const openPicker = openPickers.get(anchorElement);
    if(openPicker) {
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
            const convertEmojiList = (emojiList) => emojiList.document_id || [];
            const channelDefaultStatuses = peerId ?
                managers.appAccountManager.getChannelDefaultEmojiStatuses().then(convertEmojiStatuses) :
                Promise.resolve([]);
            const channelRestrictedStatuses = peerId ?
                managers.appAccountManager.getChannelRestrictedStatusEmojis().then(convertEmojiList) :
                Promise.resolve([]);
            return [
                Promise.all([
                    defaultStatuses,
                    peerId ? Promise.resolve([]) : managers.appUsersManager.getRecentEmojiStatuses().then(convertEmojiStatuses),
                    peerId ? Promise.resolve([]) : managers.appUsersManager.getDefaultEmojiStatuses().then(convertEmojiStatuses),
                    channelDefaultStatuses,
                    channelRestrictedStatuses,
                    managers.appEmojiManager.getRecentEmojis('custom')
                ]).then(([defaultStatuses, recentStatuses, userDefaultStatuses, channelDefaultStatuses, channelRestrictedStatuses, recentCustomStatuses]) => {
                    return filterUnique(flatten([
                        defaultStatuses,
                        recentStatuses,
                        userDefaultStatuses,
                        channelDefaultStatuses,
                        recentCustomStatuses
                    ])).filter((docId) => !channelRestrictedStatuses.includes(docId));
                })
            ];
        },
        onClick: async(emoji) => {
            var _a;
            emoticonsDropdown.toggle(false);
            const noStatus = getIconContent('star') === emoji.emoji;
            let emojiStatus;
            if(noStatus) {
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
            const update = options.onUpdate ?
                options.onUpdate(emojiStatus) :
                peerId ?
                    managers.appChatsManager.updateEmojiStatus(peerId.toChatId(), emojiStatus) :
                    managers.appUsersManager.updateEmojiStatus(emojiStatus);
            void update;
        },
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
