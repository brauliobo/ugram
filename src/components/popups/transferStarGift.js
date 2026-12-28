import {VueRegionMode} from '@/vue';
import {getCollectibleName} from '@appManagers/utils/gifts/getCollectibleName';
import confirmationPopup from '@components/confirmationPopup';
import {passwordPopup} from '@components/popups/password';
import PopupPayment from '@components/popups/payment';
import showPickUserPopup from '@components/popups/pickUser';
import TransferStarGiftPopup from '@components/popups/TransferStarGiftPopup.vue';
import styles from '@components/popups/transferStarGift.module.scss';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import Row from '@components/row';
import {toastNew} from '@components/toast';
import {wrapFormattedDuration} from '@components/wrappers/wrapDuration';
import deferredPromise from '@helpers/cancellablePromise';
import safeWindowOpen from '@helpers/dom/safeWindowOpen';
import formatDuration from '@helpers/formatDuration';
import tsNow from '@helpers/tsNow';
import rootScope from '@lib/rootScope';

export function transferStarGiftConfirmationPopup(options) {
  let submitted = false;
  const popup = createVuePopup({
    className: styles.popup,
    containerClass: styles.popupContainer,
    closable: false,
    layoutComponent: TransferStarGiftPopup,
    layoutProps: {
      gift: options.gift,
      recipient: options.recipient,
      fromOffer: options.fromOffer,
      onSubmit: () => {
        submitted = true;
        return options.handleSubmit?.();
      },
      onCancel: () => {
        submitted = true;
        options.handleCancel?.();
      }
    },
    managers: rootScope.managers,
    mode: VueRegionMode.PURE_VAPOR,
    overlayClosable: true,
    showAvatar: false,
    testId: 'transfer-star-gift-popup'
  });

  popup.addEventListener('close', () => {
    if(!submitted) {
      options.handleCancel?.();
    }
  });

  popup.show();
  return popup;
}

export default function transferStarGift(gift, toPeerId) {
  const {saved, input} = gift;
  const raw = gift.raw;
  const now = tsNow(true);
  if(saved.can_transfer_at !== undefined && saved.can_transfer_at > now) {
    toastNew({
      langPackKey: 'StarGiftTransferCooldown',
      langPackArguments: [wrapFormattedDuration(formatDuration(saved.can_transfer_at - now, 2))]
    });
    return Promise.resolve(false);
  }

  const deferred = deferredPromise();
  let peerSelectorResolved = false;

  async function handleSelection(peerId) {
    if(peerSelectorResolved) return;
    peerSelectorResolved = true;

    if(peerId === 'fragment') {
      try {
        await confirmationPopup({
          titleLangKey: 'StarGiftFragmentTransferTitle',
          descriptionLangKey: 'StarGiftFragmentTransferText',
          descriptionLangArgs: [getCollectibleName(raw)],
          button: {
            langKey: 'StarGiftFragmentTransferConfirm'
          }
        });
        const url = await passwordPopup({
          titleLangKey: 'PleaseEnterCurrentPassword',
          descriptionLangKey: 'StarGiftFragmentTransferPassword',
          descriptionLangArgs: [getCollectibleName(raw)],
          button: {
            langKey: 'Confirm'
          },
          callback: (password) => rootScope.managers.appPaymentsManager.getStarGiftWithdrawalUrl(input, password)
        });
        safeWindowOpen(url.url);
        deferred.resolve(true);
      } catch {
        deferred.resolve(false);
      }
      return;
    }

    transferStarGiftConfirmationPopup({
      gift,
      recipient: peerId,
      handleSubmit: async() => {
        const inputPeer = await rootScope.managers.appPeersManager.getInputPeerById(peerId);
        if(Number(saved?.transfer_stars ?? '0') === 0) {
          await rootScope.managers.appGiftsManager.transferStarGift(gift.input, peerId, gift.ownerId);
          deferred.resolve(true);
        } else {
          const popup = await PopupPayment.create({
            inputInvoice: {
              _: 'inputInvoiceStarGiftTransfer',
              stargift: gift.input,
              to_id: inputPeer
            },
            noShowIfStars: true
          });
          popup.addEventListener('finish', (result) => {
            if(result === 'paid') {
              if(gift.ownerId !== undefined) {
                rootScope.dispatchEvent('star_gift_list_update', {peerId: gift.ownerId});
              }
              rootScope.dispatchEvent('star_gift_list_update', {peerId});
              deferred.resolve(true);
            } else {
              deferred.resolve(false);
            }
          });
        }
      },
      handleCancel: () => deferred.resolve(false)
    });
  }

  if(toPeerId) {
    void handleSelection(toPeerId);
    return deferred;
  }

  const isOwnedByChannel = gift.ownerId && gift.ownerId.isAnyChat();
  const popup = showPickUserPopup({
    placeholder: 'StarGiftTransferTo',
    onSelect: ([{peerId}]) => handleSelection(peerId),
    exceptSelf: !isOwnedByChannel,
    selfPresence: 'StarGiftTransferToMyself',
    filterPeerTypeBy: ['isRegularUser', 'isBroadcast'],
    titleLangKey: 'StarGiftTransferTo',
    onClose: () => {
      if(!peerSelectorResolved) {
        deferred.resolve(false);
      }
    }
  });

  if(saved.can_export_at !== undefined && saved.can_export_at < now) {
    const fragmentRow = new Row({
      titleLangKey: 'StarGiftFragmentTransferItem',
      icon: 'ton',
      clickable: () => {
        void handleSelection('fragment');
        popup.hide();
      }
    });
    popup.selector.list.before(fragmentRow.container);
  }

  return deferred;
}
