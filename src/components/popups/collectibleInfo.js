import {mountVueRegion} from '@/vue';
import PopupElement from '@components/popups';
import CollectibleInfoPopup from '@components/popups/CollectibleInfoPopup.vue';
import SelectorSearch from '@components/selectorSearch';
import formatUserPhone from '@components/wrappers/formatUserPhone';
import {copyPhoneNumber, copyTmeLink, copyUsername} from '@helpers/copyContact';
import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import {formatFullSentTime} from '@helpers/date';
import {getMiddleware} from '@helpers/middleware';
import rootScope from '@lib/rootScope';
import styles from '@components/popups/collectibleInfo.module.scss';

function wrapAmount(amount, currency) {
  try {
    return paymentsWrapCurrencyAmount(amount, currency);
  } catch(err) {
    return `${amount} ${currency}`;
  }
}

// the entity a request is out for: a second click on it while it is in flight is dropped
let resolving;

/**
 * Who owns a collectible and when and for how much it was bought, as tdesktop's CollectibleInfoBox.
 * `onFail` runs when the server knows of no such collectible (or the request fails) — the caller
 * falls back to what a click on the entity does otherwise.
 */
export default async function showCollectibleInfoPopup(options) {
  const {peerId, username, phone} = options;
  const key = username ? '@' + username : '+' + phone;
  if(resolving === key) {
    return;
  }

  resolving = key;
  let info;
  try {
    const collectible = username ? {
      _: 'inputCollectibleUsername',
      username
    } : {
      _: 'inputCollectiblePhone',
      phone: '+' + String(phone).replace(/^\+/, '')
    };
    const getter = rootScope.managers.appUsernamesManager?.getCollectibleInfo ||
      rootScope.managers.appProfileManager?.getCollectibleInfo;
    info = await getter(collectible);
  } catch(err) {
    options.onFail?.();
    return;
  } finally {
    resolving = undefined;
  }

  const middlewareHelper = getMiddleware();
  const owner = SelectorSearch.renderEntity({
    key: peerId,
    middleware: middlewareHelper.get(),
    avatarSize: 30,
    meAsSaved: false
  });
  owner.element.classList.add(styles.owner);
  await Promise.all(owner.promises);

  const formatted = username ? '@' + username : formatUserPhone(phone);
  const copy = (link) => {
    if(phone) copyPhoneNumber(formatted);
    else if(link) copyTmeLink(username);
    else copyUsername(username);
  };

  const fiat = info.amount && info.currency ? wrapAmount(info.amount, info.currency) : undefined;
  const popup = new PopupElement(styles.popup, {
    closable: true,
    overlayClosable: true,
    old: true
  });

  const host = document.createElement('div');
  host.style.display = 'contents';
  popup.container.append(host);

  const mounted = mountVueRegion({
    component: CollectibleInfoPopup,
    target: host,
    props: {
      phone,
      formatted,
      ownerElement: owner.element,
      purchaseDate: formatFullSentTime(info.purchase_date, false, true),
      cryptoAmount: wrapAmount(info.crypto_amount, info.crypto_currency),
      fiat,
      url: info.url,
      onCopy: copy,
      onReady: () => popup.show()
    }
  });

  popup.addEventListener('closeAfterTimeout', () => {
    mounted.unmount();
    middlewareHelper.destroy();
  });
}
