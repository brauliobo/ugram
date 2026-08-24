var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createEffect, createSignal, on } from 'solid-js';
import PopupElement from '.';
import safeAssign from '@helpers/object/safeAssign';
import { I18nTsx } from '@helpers/solid/i18n';
import rootScope from '@lib/rootScope';
import { PeerTitleTsx } from '@components/peerTitleTsx';
import styles from '@components/popups/buyResaleGift.module.scss';
import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import { STARS_CURRENCY, TON_CURRENCY } from '@appManagers/constants';
import numberThousandSplitter from '@helpers/number/numberThousandSplitter';
import { FloatingStarsBalance } from '@components/popups/floatingStarsBalance';
import PopupPayment from '@components/popups/payment';
import { StarGiftTransferPreview } from '@components/stargifts/transferPreview';
import { ChipTab, ChipTabs } from '@components/chipTabs';
export default class PopupBuyResaleGift extends PopupElement {
    constructor(options) {
        super(styles.popup, {
            overlayClosable: true,
            body: true
        });
        this.finished = false;
        this.addEventListener('close', () => {
            if (!this.finished) {
                this.dispatchEvent('finish', false);
            }
        });
        safeAssign(this, options);
        this.header.remove();
        this.construct();
    }
    construct() {
        return __awaiter(this, void 0, void 0, function* () {
            this.appendSolidBody(() => this._construct());
        });
    }
    _construct() {
        var _a;
        const [ton, setTon] = createSignal((_a = this.gift.resellOnlyTon) !== null && _a !== void 0 ? _a : false);
        const gift = this.gift.raw;
        createEffect(on(ton, (ton) => {
            this.setButtons([
                {
                    langKey: 'StarGiftResaleBuyConfirm',
                    langArgs: [
                        ton ?
                            paymentsWrapCurrencyAmount(this.gift.resellPriceTon, TON_CURRENCY) :
                            paymentsWrapCurrencyAmount(this.gift.resellPriceStars, STARS_CURRENCY)
                    ],
                    callback: () => __awaiter(this, void 0, void 0, function* () {
                        const popup = yield PopupPayment.create({
                            inputInvoice: {
                                _: 'inputInvoiceStarGiftResale',
                                pFlags: { ton: ton ? true : undefined },
                                slug: gift.slug,
                                to_id: yield rootScope.managers.appPeersManager.getInputPeerById(this.recipientId)
                            },
                            noShowIfStars: true,
                            purpose: 'stargift'
                        });
                        popup.addEventListener('finish', (result) => {
                            if (result === 'paid' || result === 'pending') {
                                this.finished = true;
                                this.dispatchEvent('finish', true);
                                this.hide();
                            }
                        });
                        return false;
                    })
                },
                {
                    langKey: 'Cancel',
                    callback: () => {
                        this.finished = true;
                        this.dispatchEvent('finish', false);
                    }
                }
            ]);
        }));
        return (<>
        {gift.pFlags.resale_ton_only ? (<div class={/* @once */styles.onlyTon}>
            <I18nTsx key="StarGiftResaleOnlyTon"/>
          </div>) : (<ChipTabs value={ton() ? 'ton' : 'stars'} view="primary" onChange={(value) => setTon(value === 'ton')}>
            <ChipTab value="stars">
              <I18nTsx key="StarGiftResalePayInStars"/>
            </ChipTab>
            <ChipTab value="ton">
              <I18nTsx key="StarGiftResalePayInTon"/>
            </ChipTab>
          </ChipTabs>)}

        <StarGiftTransferPreview class={/* @once */styles.graph} gift={this.gift} recipient={this.recipientId}/>

        <I18nTsx class={/* @once */styles.title} key="ConfirmPayment"/>

        <div class={/* @once */styles.text}>
          <I18nTsx key={this.recipientId !== rootScope.myId ? 'StarGiftResaleBuyTextWithRecipient' : 'StarGiftResaleBuyText'} args={[
                <span>
                {gift.title}
                &nbsp;#{numberThousandSplitter(gift.num)}
              </span>,
                ton() ?
                    paymentsWrapCurrencyAmount(this.gift.resellPriceTon, TON_CURRENCY, false, false, true) :
                    paymentsWrapCurrencyAmount(this.gift.resellPriceStars, STARS_CURRENCY, false, false, true),
                this.recipientId !== rootScope.myId && <PeerTitleTsx peerId={this.recipientId}/>
            ]}/>
        </div>
        <FloatingStarsBalance class={styles.starsBalance} ton={ton()}/>
      </>);
    }
}
