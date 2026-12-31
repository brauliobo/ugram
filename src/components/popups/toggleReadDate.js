import {mountVueRegion} from '@/vue';
import PopupElement from '@components/popups';
import PopupPremium from '@components/popups/premium';
import ToggleReadDatePopup from '@components/popups/ToggleReadDatePopup.vue';
import {toastNew} from '@components/toast';
import wrapLocalSticker from '@components/wrappers/localSticker';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import liteMode from '@helpers/liteMode';
import apiManagerProxy from '@lib/apiManagerProxy';
import backend from '@backend';
import {PrivacyRuleInputKind} from '@backend/model';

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

  async construct() {
    const map = {
      lastSeen: {
        title1: 'PremiumLastSeenHeader1',
        text1: 'PremiumLastSeenText1',
        lockedText: 'PremiumLastSeenText1Locked',
        buttonText1: 'PremiumLastSeenButton1',
        onClick: async() => {
          await backend.privacy.setPrivacy('inputPrivacyKeyStatusTimestamp', [backend.model.input.privacyRule(PrivacyRuleInputKind.ALLOW_ALL)]);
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
          const globalPrivacy = await backend.privacy.getGlobalPrivacySettings();
          const draft = backend.model.privacy.toGlobalPrivacyDraft(globalPrivacy);
          await backend.privacy.setGlobalPrivacySettings(
            backend.model.input.globalPrivacySettings({...draft, hideReadMarks: false})
          );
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

    const host = document.createElement('div');
    host.style.display = 'contents';
    this.body.append(host);

    const mounted = mountVueRegion({
      component: ToggleReadDatePopup,
      target: host,
      props: {
        details,
        titles,
        isPremiumPurchaseBlocked,
        stickerContainer,
        onPrimaryAction: details.onClick,
        onPremiumAction: () => {
          this.hide();
          PopupPremium.show();
        }
      }
    });

    this.addEventListener('closeAfterTimeout', () => {
      mounted.unmount();
    });

    this.show();
  }
}
