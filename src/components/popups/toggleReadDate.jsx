import PopupElement from '.';
import {i18n} from '@lib/langPack';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import apiManagerProxy from '@lib/apiManagerProxy';
import {DelimiterWithText} from '@components/chat/giveawayNative';
import PopupPremium from '@components/popups/premium';
import wrapLocalSticker from '@components/wrappers/localSticker';
import liteMode from '@helpers/liteMode';
import {toastNew} from '@components/toast';
import toggleDisability from '@helpers/dom/toggleDisability';
import {attachClickEvent} from '@helpers/dom/clickEvent';

export default class PopupToggleReadDate extends PopupElement {
  constructor(peerId, type) {
    super('popup-toggle-read-date', {
      closable: true,
      overlayClosable: true,
      body: true
    });
    this.peerId = peerId;
    this.type = type;
    void this.construct();
  }

  createPart({title, text, buttonText, onClick, isPremium}) {
    const fragment = document.createDocumentFragment();
    const titleElement = document.createElement('div');
    titleElement.className = 'popup-toggle-read-date-title';
    titleElement.append(title);
    const subtitleElement = document.createElement('div');
    subtitleElement.className = 'popup-toggle-read-date-subtitle';
    subtitleElement.append(text);
    const button = document.createElement('button');
    button.className = 'btn-primary btn-color-primary popup-toggle-read-date-button' + (isPremium ? ' popup-gift-premium-confirm shimmer' : '');
    button.append(i18n(buttonText));
    attachClickEvent(button, () => {
      const result = onClick();
      if(result instanceof Promise) {
        const restore = toggleDisability(button, true);
        result.finally(restore);
      }
    }, {listenerSetter: this.listenerSetter});
    fragment.append(titleElement, subtitleElement, button);
    return fragment;
  }

  createContent(details) {
    const content = document.createDocumentFragment();
    const sticker = document.createElement('div');
    sticker.className = 'popup-toggle-read-date-sticker';
    sticker.append(this.stickerContainer);
    content.append(sticker, this.createPart({
      title: i18n(details.title1),
      text: i18n(this.isPremiumPurchaseBlocked ? details.lockedText : details.text1, [this.titles[0]]),
      buttonText: details.buttonText1,
      onClick: details.onClick
    }));
    if(!this.isPremiumPurchaseBlocked) {
      content.append(DelimiterWithText({langKey: 'PremiumOr'}), this.createPart({
        title: i18n(details.title2),
        text: i18n(details.text2, [this.titles[1]]),
        buttonText: details.buttonText2,
        isPremium: true,
        onClick: () => {
          this.hide();
          PopupPremium.show();
        }
      }));
    }
    return content;
  }

  async construct() {
    const map = {
      lastSeen: {
        title1: 'PremiumLastSeenHeader1',
        text1: 'PremiumLastSeenText1',
        lockedText: 'PremiumLastSeenText1Locked',
        buttonText1: 'PremiumLastSeenButton1',
        onClick: async() => {
          await this.managers.appPrivacyManager.setPrivacy('inputPrivacyKeyStatusTimestamp', [{_: 'inputPrivacyValueAllowAll'}]);
          this.hide();
          toastNew({langPackKey: 'PremiumLastSeenSet'});
        },
        title2: 'PremiumLastSeenHeader2',
        text2: 'PremiumLastSeenText2',
        buttonText2: 'PremiumLastSeenButton2'
      },
      readTime: {
        title1: 'PremiumReadHeader1',
        text1: 'PremiumReadText1',
        lockedText: 'PremiumReadText1Locked',
        buttonText1: 'PremiumReadButton1',
        onClick: async() => {
          const globalPrivacy = await this.managers.appPrivacyManager.getGlobalPrivacySettings();
          await this.managers.appPrivacyManager.setGlobalPrivacySettings({
            _: 'globalPrivacySettings',
            pFlags: {...globalPrivacy.pFlags, hide_read_marks: undefined}
          });
          this.hide();
          toastNew({langPackKey: 'PremiumReadSet'});
        },
        title2: 'PremiumReadHeader2',
        text2: 'PremiumReadText2',
        buttonText2: 'PremiumReadButton2'
      }
    };
    const details = map[this.type];
    const [titles, isPremiumPurchaseBlocked, stickerContainer] = await Promise.all([
      Promise.all(new Array(2).fill(0).map(() => wrapPeerTitle({peerId: this.peerId, onlyFirstName: true}))),
      apiManagerProxy.isPremiumPurchaseBlocked(),
      wrapLocalSticker({
        width: 86,
        height: 86,
        assetName: this.type === 'lastSeen' ? 'large_lastseen' : 'large_readtime',
        middleware: this.middlewareHelper.get(),
        loop: false,
        autoplay: liteMode.isAvailable('stickers_chat')
      }).then(async({container, promise}) => {
        await promise;
        return container;
      })
    ]);
    if(this.destroyed) return;
    this.titles = titles;
    this.isPremiumPurchaseBlocked = isPremiumPurchaseBlocked;
    this.stickerContainer = stickerContainer;
    this.body.append(this.createContent(details));
    this.show();
  }
}
