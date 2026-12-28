import filterUnique from '@helpers/array/filterUnique';
import flatten from '@helpers/array/flatten';
import cloneDOMRect from '@helpers/dom/cloneDOMRect';
import {getOverlayRoot} from '@helpers/appWindow';
import {EmoticonsDropdown} from '@components/emoticonsDropdown';
import EmojiTab from '@components/emoticonsDropdown/tabs/emoji';
import Icon, {getIconContent} from '@components/icon';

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
    managers,
    mainSets: () => {
      const defaultStatuses = managers.appStickersManager
        .getLocalStickerSet('inputStickerSetEmojiDefaultStatuses')
        .then((stickerSet) => stickerSet.documents.map((doc) => doc.id));

      const convertEmojiStatuses = (emojiStatuses) => {
        return emojiStatuses.statuses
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
        ]).then(([
          defaultList,
          recentStatuses,
          userDefaultStatuses,
          channelDefaults,
          channelRestricted,
          recentCustomStatuses
        ]) => {
          return filterUnique(flatten([
            defaultList,
            recentStatuses,
            userDefaultStatuses,
            channelDefaults,
            recentCustomStatuses
          ])).filter((docId) => !channelRestricted.includes(docId));
        })
      ];
    },
    onClick: async(emoji) => {
      emoticonsDropdown.toggle(false);
      const noStatus = getIconContent('star') === emoji.emoji;
      let emojiStatus;
      if(noStatus) {
        emojiStatus = {_: 'emojiStatusEmpty'};
      } else {
        emojiStatus = {
          _: 'emojiStatus',
          document_id: emoji.docId
        };
        options.onChosen?.();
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
    });
  });
}
