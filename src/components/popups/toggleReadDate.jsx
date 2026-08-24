var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import PopupElement from '.';
import { i18n } from '@lib/langPack';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import apiManagerProxy from '@lib/apiManagerProxy';
import { DelimiterWithText } from '@components/chat/giveaway';
import PopupPremium from '@components/popups/premium';
import wrapLocalSticker from '@components/wrappers/localSticker';
import liteMode from '@helpers/liteMode';
import { toastNew } from '@components/toast';
import toggleDisability from '@helpers/dom/toggleDisability';
export default class PopupToggleReadDate extends PopupElement {
    constructor(peerId, type) {
        super('popup-toggle-read-date', {
            closable: true,
            overlayClosable: true,
            body: true
        });
        this.peerId = peerId;
        this.type = type;
        this.construct();
    }
    _construct() {
        const Part = (props) => {
            let button;
            return (<>
          <div class="popup-toggle-read-date-title">{props.title}</div>
          <div class="popup-toggle-read-date-subtitle">{props.text}</div>
          <button ref={button} class={'btn-primary btn-color-primary popup-toggle-read-date-button' + (props.isPremium ? ' popup-gift-premium-confirm shimmer' : '')} onClick={() => {
                    const result = props.onClick();
                    if (result instanceof Promise) {
                        toggleDisability(button, true);
                    }
                }}>
            {i18n(props.buttonText)}
          </button>
        </>);
        };
        const map = {
            lastSeen: {
                title1: 'PremiumLastSeenHeader1',
                text1: 'PremiumLastSeenText1',
                lockedText: 'PremiumLastSeenText1Locked',
                buttonText1: 'PremiumLastSeenButton1',
                onClick: () => __awaiter(this, void 0, void 0, function* () {
                    yield this.managers.appPrivacyManager.setPrivacy('inputPrivacyKeyStatusTimestamp', [{ _: 'inputPrivacyValueAllowAll' }]);
                    this.hide();
                    toastNew({ langPackKey: 'PremiumLastSeenSet' });
                }),
                title2: 'PremiumLastSeenHeader2',
                text2: 'PremiumLastSeenText2',
                buttonText2: 'PremiumLastSeenButton2'
            },
            readTime: {
                title1: 'PremiumReadHeader1',
                text1: 'PremiumReadText1',
                lockedText: 'PremiumReadText1Locked',
                buttonText1: 'PremiumReadButton1',
                onClick: () => __awaiter(this, void 0, void 0, function* () {
                    const globalPrivacy = yield this.managers.appPrivacyManager.getGlobalPrivacySettings();
                    yield this.managers.appPrivacyManager.setGlobalPrivacySettings({
                        _: 'globalPrivacySettings',
                        pFlags: Object.assign(Object.assign({}, globalPrivacy.pFlags), { hide_read_marks: undefined })
                    });
                    this.hide();
                    toastNew({ langPackKey: 'PremiumReadSet' });
                }),
                title2: 'PremiumReadHeader2',
                text2: 'PremiumReadText2',
                buttonText2: 'PremiumReadButton2'
            }
        };
        const details = map[this.type];
        return (<>
        <div class="popup-toggle-read-date-sticker">
          {this.stickerContainer}
        </div>
        <Part title={i18n(details.title1)} text={i18n(this.isPremiumPurchaseBlocked ? details.lockedText : details.text1, [this.titles[0]])} buttonText={details.buttonText1} onClick={details.onClick}/>
        {!this.isPremiumPurchaseBlocked && (<>
            <DelimiterWithText langKey="PremiumOr"/>
            <Part title={i18n(details.title2)} text={i18n(details.text2, [this.titles[1]])} buttonText={details.buttonText2} onClick={() => {
                    this.hide();
                    PopupPremium.show();
                }} isPremium/>
          </>)}
      </>);
    }
    construct() {
        return __awaiter(this, void 0, void 0, function* () {
            const [titles, isPremiumPurchaseBlocked, stickerContainer] = yield Promise.all([
                Promise.all(new Array(2).fill(0).map(() => wrapPeerTitle({ peerId: this.peerId, onlyFirstName: true }))),
                apiManagerProxy.isPremiumPurchaseBlocked(),
                wrapLocalSticker({
                    width: 86,
                    height: 86,
                    assetName: this.type === 'lastSeen' ? 'large_lastseen' : 'large_readtime',
                    middleware: this.middlewareHelper.get(),
                    loop: false,
                    autoplay: liteMode.isAvailable('stickers_chat')
                }).then((_a) => __awaiter(this, [_a], void 0, function* ({ container, promise }) {
                    yield promise;
                    return container;
                }))
            ]);
            this.titles = titles;
            this.isPremiumPurchaseBlocked = isPremiumPurchaseBlocked;
            this.stickerContainer = stickerContainer;
            this.appendSolid(() => this._construct());
            this.show();
        });
    }
}
