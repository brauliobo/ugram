import {attachClickEvent} from '@helpers/dom/clickEvent';
import paymentsWrapCurrencyAmount, {formatNanoton, nanotonToJsNumber} from '@helpers/paymentsWrapCurrencyAmount';
import useStars from '@stores/stars';
import PopupStars from '@components/popups/stars';
import PopupElement from '@components/popups';
import {i18n} from '@lib/langPack';
import rootScope from '@lib/rootScope';
import Icon from '@components/icon';
import styles from '@components/popups/floatingStarsBalance.module.scss';

function appendTranslatedBalance(element, ton, value, converted) {
  element.replaceChildren();
  const amount = document.createElement('b');
  amount.textContent = ton ? formatNanoton(value) : String(value ?? 0);
  const label = i18n('StarsBalanceLong', [
    ton ? Icon('ton') : Icon('star', 'stars-star-icon'),
    amount
  ]);
  element.append(label);
  element.append(label);
  if(ton && converted) {
    const usd = document.createElement('div');
    usd.className = styles.tonUsd;
    usd.textContent = `~${converted}`;
    element.append(usd);
  }
}

export function FloatingStarsBalance(props = {}) {
  const element = document.createElement('div');
  element.className = [styles.container, props.class].filter(Boolean).join(' ');
  const balance = useStars(!!props.ton);
  let rate;
  let current;
  const render = () => {
    current = balance();
    const converted = props.ton && rate && current !== undefined ? paymentsWrapCurrencyAmount(nanotonToJsNumber(current) * rate * 100, 'USD') : props.ton ? '...' : undefined;
    appendTranslatedBalance(element, !!props.ton, current, converted);
    if(!props.ton) {
      const more = document.createElement('a');
      more.className = styles.getMore;
      more.textContent = i18n('GetMoreStars').textContent;
      attachClickEvent(more, () => PopupElement.createPopup(PopupStars));
      element.append(more);
    }
  };
  render();
  const unsubscribe = balance.subscribe?.(render);
  rootScope.managers.apiManager.getAppConfig().then((config) => {
    rate = config.latest?.ton_usd_rate;
    render();
  }).catch(() => {});
  props.middleware?.onClean?.(() => unsubscribe?.());
  return element;
}
