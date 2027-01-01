import {mountVueRegion, VueRegionMode} from '@/vue';
import ChatRemoveFeePlate from '@/vue/chat/ChatRemoveFeePlate.vue';
import fromLocalThenFetch from '@helpers/fromLocalThenFetch';
import {fullPeersStore, getCachedFullPeer} from '@stores/fullPeers';
import {getMonoforumDialog} from '@stores/dialogs';
import {getPeer} from '@stores/peers';
import {i18n} from '@lib/langPack';
import confirmationPopup from '@components/confirmationPopup';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import {createTopbarPlate} from '@components/chat/topbarPlate';
import backend from '@backend';

const className = 'remove-fee';

export default function createChatRemoveFeePlate(topbar, chat) {
  let args;
  let snapshot = {args: undefined};
  const subscribers = new Set();

  const publish = () => {
    snapshot = {args};
    subscribers.forEach((subscriber) => subscriber(snapshot));
  };

  const controller = {
    getSnapshot: () => snapshot,
    subscribe(subscriber) {
      subscribers.add(subscriber);
      return () => subscribers.delete(subscriber);
    }
  };

  function hide() {
    plate.setHidden(true);
    args = undefined;
    publish();
  }

  const onRemoveFee = async() => {
    if(!args) return;
    await openRemoveFeePopup({
      parentPeerId: args.monoforumThreadId ? args.peerId : undefined,
      peerId: args.monoforumThreadId || args.peerId
    });
    hide();
  };

  const host = document.createElement('div');
  host.dataset.vueMountOwner = 'chat-remove-fee-plate';
  host.style.display = 'contents';

  const plate = createTopbarPlate({
    modifier: className,
    height: 74,
    onVisibilityChange: () => topbar.setFloating(),
    render: () => host
  });

  const mountHandle = mountVueRegion({
    component: ChatRemoveFeePlate,
    target: host,
    mode: VueRegionMode.PURE_VAPOR,
    props: {
      controller,
      onRemoveFee
    }
  });

  const show = (next) => {
    args = next;
    publish();
    plate.setHidden(false);
  };

  const setPeerId = (peerId) => {
    if(chat.isMonoforum && chat.canManageDirectMessages && chat.monoforumThreadId) {
      const chatPeer = getPeer(peerId);
      const dialog = getMonoforumDialog(peerId, chat.monoforumThreadId);
      const starsCharged = backend.model.peer.isChannel(chatPeer) && !backend.model.peer.isForbidden(chatPeer) && +(backend.model.peer.paidMessagesStars(chatPeer) || 0);
      const apply = () => {
        if(!starsCharged || !dialog || backend.model.dialog.hasNoPaidMessagesException(dialog)) return hide;
        return () => show({peerId, starsCharged, monoforumThreadId: chat.monoforumThreadId});
      };
      return {cached: !!(chatPeer && dialog), result: Promise.resolve(apply())};
    }
    if(!peerId.isUser()) return {cached: true, result: Promise.resolve(hide)};
    const painted = fromLocalThenFetch(getCachedFullPeer(peerId), () => fullPeersStore.request(peerId));
    return {
      cached: painted.cached,
      result: painted.result.then((fullUser) => {
        const starsCharged = +(backend.model.peer.chargedMessageStars(fullUser?.settings) || 0);
        return starsCharged ? () => show({peerId, starsCharged}) : hide;
      })
    };
  };

  return {
    ...plate,
    setPeerId,
    hide,
    destroy() {
      mountHandle.unmount();
      subscribers.clear();
      host.remove();
      plate.destroy();
    }
  };
}

export async function openRemoveFeePopup({peerId, parentPeerId, requirePayment}) {
  const userId = peerId.toUserId();
  const revenue = !requirePayment ? await backend.payments.getPaidMessagesRevenue({peerId: userId, parentPeerId}) : undefined;
  const shouldRefund = await confirmationPopup({
    titleLangKey: requirePayment ? 'PaidMessages.ChargeFee' : 'PaidMessages.RemoveFee',
    descriptionLangKey: requirePayment ? 'PaidMessages.ChargeFeeWarning' : 'PaidMessages.RemoveFeeWarning',
    descriptionLangArgs: [await wrapPeerTitle({peerId, onlyFirstName: true})],
    checkbox: revenue ? {text: 'PaidMessages.RemoveFeeRefund', textArgs: [i18n('Stars', [revenue])]} : undefined,
    button: {langKey: 'Confirm'}
  });
  await backend.users.toggleNoPaidMessagesException({userId, refundCharged: shouldRefund, parentPeerId, requirePayment});
}
