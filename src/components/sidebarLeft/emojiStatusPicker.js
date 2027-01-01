import filterUnique from '@helpers/array/filterUnique';
import flatten from '@helpers/array/flatten';
import cloneDOMRect from '@helpers/dom/cloneDOMRect';
import {getOverlayRoot} from '@helpers/appWindow';
import {EmoticonsDropdown} from '@components/emoticonsDropdown';
import EmojiTab from '@components/emoticonsDropdown/tabs/emoji';
import Icon, {getIconContent} from '@components/icon';
import backend from '@backend';

const openPickers = new WeakMap();

export function openEmojiStatusPicker(options) {
  const {anchorElement, peerId} = options;
  const openPicker = openPickers.get(anchorElement);
  if(openPicker) {
    openPicker.toggle(false);
    return;
  }

  const emojiTab = new EmojiTab({
    noRegularEmoji: true,
    mainSets: () => {
      const defaultStatuses = backend.stickers.getLocalStickerSet('inputStickerSetEmojiDefaultStatuses')
        .then((stickerSet) => stickerSet.documents.map((doc) => doc.id));

      const convertEmojiStatuses = (emojiStatuses) => {
        return emojiStatuses.statuses
          .map((status) => backend.model.media.customEmojiId(status))
          .filter(Boolean);
      };

      const convertEmojiList = (emojiList) => emojiList.document_id || [];

      const channelDefaultStatuses = peerId ?
        backend.account.getChannelEmojiStatuses().then(convertEmojiStatuses) :
        Promise.resolve([]);
      const channelRestrictedStatuses = peerId ?
        backend.account.getRestrictedChannelEmojiStatuses().then(convertEmojiList) :
        Promise.resolve([]);

      return [
        Promise.all([
          defaultStatuses,
          peerId ? Promise.resolve([]) : backend.profile.getRecentEmojiStatuses().then(convertEmojiStatuses),
          peerId ? Promise.resolve([]) : backend.profile.getDefaultEmojiStatuses().then(convertEmojiStatuses),
          channelDefaultStatuses,
          channelRestrictedStatuses,
          backend.stickers.getRecentEmojis('custom')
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
        emojiStatus = backend.model.input.emojiStatus({empty: true});
      } else {
        emojiStatus = backend.model.input.emojiStatus({documentId: emoji.docId});
        options.onChosen?.();
      }

      const update = options.onUpdate ?
        options.onUpdate(emojiStatus) :
        peerId ?
          backend.chats.updateEmojiStatus(peerId.toChatId(), emojiStatus) :
          backend.users.updateEmojiStatus(emojiStatus);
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
