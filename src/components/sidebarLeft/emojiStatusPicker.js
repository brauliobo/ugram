import Button from '@components/button';
import confirmationPopup, {ignoreConfirmationCancel} from '@components/confirmationPopup';
import {toastNew} from '@components/toast';
import filterUnique from '@helpers/array/filterUnique';
import flatten from '@helpers/array/flatten';
import cloneDOMRect from '@helpers/dom/cloneDOMRect';
import {getOverlayRoot} from '@helpers/appWindow';
import {EmoticonsDropdown} from '@components/emoticonsDropdown';
import EmojiTab from '@components/emoticonsDropdown/tabs/emoji';
import Icon, {getIconContent} from '@components/icon';
import backend from '@backend';
import {StickerSetRefKind} from '@backend/model';

const openPickers = new WeakMap();

export function openEmojiStatusPicker(options) {
  const {anchorElement, peerId} = options;
  const collectibles = new Map();
  let hasRecents = false;
  return openCustomEmojiPicker(anchorElement, {
    mainSets: () => {
      const defaultStatuses = backend.stickers.getStickerSet(backend.model.input.stickerSetRef({kind: StickerSetRefKind.EMOJI_DEFAULT_STATUSES}))
        .then((stickerSet) => stickerSet.documents.map((doc) => doc.id));

      const convertEmojiStatuses = (emojiStatuses) => {
        return emojiStatuses.statuses
          .map((status) => backend.model.media.customEmojiId(status))
          .filter(Boolean);
      };

      const channelDefaultStatuses = peerId ?
        backend.account.getChannelEmojiStatuses().then(convertEmojiStatuses) :
        Promise.resolve([]);
      const channelRestrictedStatuses = peerId ?
        backend.account.getRestrictedChannelEmojiStatuses() :
        Promise.resolve([]);

      return [
        Promise.all([
          peerId ? [] : backend.profile.getCollectibleEmojiStatuses(),
          defaultStatuses,
          peerId ? Promise.resolve([]) : backend.profile.getRecentEmojiStatuses().then(convertEmojiStatuses),
          peerId ? Promise.resolve([]) : backend.profile.getDefaultEmojiStatuses().then(convertEmojiStatuses),
          channelDefaultStatuses,
          channelRestrictedStatuses,
          backend.stickers.getRecentEmojis('custom')
        ]).then(([
          collectibleStatuses,
          defaultList,
          recentStatuses,
          userDefaultStatuses,
          channelDefaults,
          channelRestricted,
          recentCustomStatuses
        ]) => {
          hasRecents = recentStatuses.length > 0;
          for(const status of collectibleStatuses) collectibles.set(String(backend.model.media.customEmojiId(status)), status);
          return filterUnique(flatten([
            [...collectibles.keys()],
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
      const noStatus = getIconContent('star') === emoji.emoji;
      let emojiStatus;
      if(noStatus) {
        emojiStatus = backend.model.input.emojiStatus({empty: true});
      } else {
        emojiStatus = collectibles.get(emoji.docId) || backend.model.input.emojiStatus({documentId: emoji.docId});
        options.onChosen?.();
      }

      const update = options.onUpdate ?
        options.onUpdate(emojiStatus) :
        backend.profile.setEmojiStatus(peerId ? {peerId, emojiStatus} : {emojiStatus});
      await Promise.resolve(update).catch(() => toastNew({langPackKey: 'ChatAppearanceError'}));
    },
    canHaveEmojiTimer: true,
    ready(emojiTab, dropdown, textColor) {
      const emojiElement = Icon('star', 'super-emoji-premium-icon');
      emojiElement.style.color = 'var(--' + textColor + ')';
      const category = emojiTab.getCustomCategory();
      emojiTab.addEmojiToCategory({category, element: emojiElement, batch: false, prepend: true});
      if(!hasRecents) return;
      const clear = Button('btn-primary btn-transparent', {text: 'ClearRecentEmojiStatuses'});
      clear.onclick = () => {
        dropdown.toggle(false);
        confirmationPopup({
          titleLangKey: 'ClearRecentEmojiStatuses',
          descriptionLangKey: 'ClearRecentEmojiStatusesAlert',
          button: {langKey: 'ClearRecentEmojiStatuses', isDanger: true}
        }).then(() => backend.profile.clearRecentEmojiStatuses().catch(() =>
          toastNew({langPackKey: 'ChatAppearanceError'})), ignoreConfirmationCancel);
      };
      category.elements.container.prepend(clear);
    }
  });
}

export function openCustomEmojiPicker(anchorElement, {mainSets, onClick, canHaveEmojiTimer, canUsePremiumEmojiAlways, ready}) {
  const openPicker = openPickers.get(anchorElement);
  if(openPicker) {
    openPicker.toggle(false);
    return;
  }

  const emojiTab = new EmojiTab({
    noRegularEmoji: true,
    mainSets,
    canUsePremiumEmojiAlways,
    canHaveEmojiTimer,
    onClick: (emoji) => {
      emoticonsDropdown.toggle(false);
      onClick(emoji);
    }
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

  emojiTab.initPromise.then(() => ready?.(emojiTab, emoticonsDropdown, textColor), () => {
    emoticonsDropdown.toggle(false);
    toastNew({langPackKey: 'ChatAppearanceError'});
  });
}
