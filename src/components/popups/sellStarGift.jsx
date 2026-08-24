var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createEffect, createMemo, createSignal, on, onMount } from 'solid-js';
import PopupElement from '.';
import safeAssign from '@helpers/object/safeAssign';
import styles from '@components/popups/sellStarGift.module.scss';
import I18n from '@lib/langPack';
import Row from '@components/rowTsx';
import CheckboxFieldTsx from '@components/checkboxFieldTsx';
import { fastRaf } from '@helpers/schedulers';
import { I18nTsx } from '@helpers/solid/i18n';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import { toastNew } from '@components/toast';
import { formatNanoton, nanotonToJsNumber, parseNanotonFromDecimal } from '@helpers/paymentsWrapCurrencyAmount';
import Section from '@components/section';
import { StarGiftPriceInputField } from '@components/stargifts/stargiftPriceInputField';
import bigInt from 'big-integer';
export default class PopupSellStarGift extends PopupElement {
    constructor(options) {
        super(styles.popup, {
            closable: true,
            overlayClosable: true,
            title: 'StarGiftSellTitlePopup',
            withConfirm: true,
            withFooterConfirm: true,
            body: true,
            footer: true
        });
        this.finished = false;
        this.addEventListener('close', () => {
            if (!this.finished) {
                this.dispatchEvent('finish', 'cancel');
            }
        });
        safeAssign(this, options);
        this.btnConfirmI18n = new I18n.IntlElement({ key: 'StarGiftSellButton' });
        this.btnConfirm.replaceChildren(this.btnConfirmI18n.element);
        this.construct();
    }
    construct() {
        return __awaiter(this, void 0, void 0, function* () {
            const [appConfig, floorPrice] = yield Promise.all([
                this.managers.apiManager.getAppConfig(),
                this.managers.appGiftsManager.getFloorPrice(this.gift.raw.title)
            ]);
            this.appendSolid(() => this._construct({ appConfig, floorPrice }));
            this.show();
        });
    }
    _construct({ appConfig, floorPrice }) {
        var _a, _b, _c;
        const [ton, setTon] = createSignal((_a = this.gift.resellOnlyTon) !== null && _a !== void 0 ? _a : false);
        const [sellAmount, setSellAmount] = createSignal('');
        if (this.gift.resellOnlyTon && this.gift.resellPriceTon) {
            setSellAmount(String(nanotonToJsNumber(this.gift.resellPriceTon)));
        }
        else if (this.gift.resellPriceStars) {
            setSellAmount(String(this.gift.resellPriceStars));
        }
        else if (floorPrice) {
            setSellAmount(String(bigInt.min(floorPrice, appConfig.stars_stargift_resale_amount_max)));
        }
        const [loading, setLoading] = createSignal(false);
        const inputError = createMemo(() => {
            const sellAmount$ = sellAmount();
            if (!sellAmount$)
                return undefined;
            if (ton()) {
                const nanoton = parseNanotonFromDecimal(sellAmount$);
                const min = appConfig.ton_stargift_resale_amount_min;
                const max = appConfig.ton_stargift_resale_amount_max;
                if (nanoton.lt(min)) {
                    return ['StarGiftMinSellAmountTon', [formatNanoton(min)]];
                }
                if (nanoton.gt(max)) {
                    return ['StarGiftMaxSellAmountTon', [formatNanoton(max)]];
                }
                return undefined;
            }
            const value = +sellAmount$;
            const min = appConfig.stars_stargift_resale_amount_min;
            const max = appConfig.stars_stargift_resale_amount_max;
            if (value < min) {
                return ['StarGiftMinSellAmountStars', [min]];
            }
            if (value > max) {
                return ['StarGiftMaxSellAmountStars', [max]];
            }
            return undefined;
        });
        const afterCommission = createMemo(() => {
            if (ton()) {
                const nanoton = parseNanotonFromDecimal(sellAmount());
                const commission = appConfig.ton_stargift_resale_commission_permille;
                const nanotonAfter = nanoton.multiply(commission).divide(1000).toString();
                return formatNanoton(nanotonAfter, 2);
            }
            const value = +sellAmount();
            const commission = appConfig.stars_stargift_resale_commission_permille;
            return Math.floor(value * (commission / 1000));
        });
        const percentage = () => (ton() ? appConfig.ton_stargift_resale_commission_permille : appConfig.stars_stargift_resale_commission_permille) / 10;
        createEffect(on(() => [inputError(), sellAmount()], ([error, sellAmount]) => {
            this.btnConfirm.toggleAttribute('disabled', !!error || (!sellAmount && !this.allowUnlist));
            if (!sellAmount && this.allowUnlist) {
                this.btnConfirmI18n.update({ key: 'StarGiftUnlistButton' });
            }
            else {
                this.btnConfirmI18n.update({ key: 'StarGiftSellButton' });
            }
        }));
        let inputRef;
        onMount(() => {
            attachClickEvent(this.btnConfirm, () => {
                setLoading(true);
                let amount;
                if (!sellAmount() && this.allowUnlist) {
                    amount = null;
                }
                else {
                    amount = ton() ? {
                        _: 'starsTonAmount',
                        amount: parseNanotonFromDecimal(sellAmount()).toString()
                    } : {
                        _: 'starsAmount',
                        amount: +sellAmount(),
                        nanos: 0
                    };
                }
                this.managers.appGiftsManager.updateResalePrice(this.gift.input, amount).then(() => {
                    this.dispatchEvent('finish', amount === null ? 'unlist' : 'list');
                    this.hide();
                }).catch(() => {
                    toastNew({ langPackKey: 'Error.AnError' });
                    setLoading(false);
                });
            });
            fastRaf(() => {
                inputRef.focus();
            });
        });
        return (<>
        <Section caption={<I18nTsx key={sellAmount() ?
                    ton() ? 'StarGiftYouWillReceiveTon' : 'StarGiftYouWillReceiveStars' :
                    'StarGiftYouWillReceivePercent'} args={sellAmount() ? [String(afterCommission()), String(percentage())] : String(percentage())}/>}>
          <StarGiftPriceInputField class={styles.input} label={ton() ? 'StarGiftSellTitleTon' : 'StarGiftSellTitleStars'} value={sellAmount()} onValueChange={setSellAmount} ton={ton()} errorLabel={(_b = inputError()) === null || _b === void 0 ? void 0 : _b[0]} errorLabelOptions={(_c = inputError()) === null || _c === void 0 ? void 0 : _c[1]} instanceRef={ref => { inputRef = ref.input; }} disabled={loading()}/>
        </Section>
        <Section caption="StarGiftOnlyAcceptTonInfo">
          <Row disabled={loading()}>
            <Row.CheckboxField>
              <CheckboxFieldTsx checked={ton()} text="StarGiftOnlyAcceptTon" onChange={setTon}/>
            </Row.CheckboxField>
          </Row>
        </Section>
      </>);
    }
}
