import callbackify from '@helpers/callbackify';
import namedPromises from '@helpers/namedPromises';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import {i18n} from '@lib/langPack';
import confirmationPopup from '@components/confirmationPopup';
import Icon from '@components/icon';
import PeerTitle from '@components/peerTitle';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import TopbarPlate, {createTopbarPlate} from '@components/chat/topbarPlate';

const className = 'remove-fee';

function createBody(args, chat, hide) {
  const body = document.createElement('div');
  body.className = `pinned-${className}-content`;
  if(!args) return body;
  const peerTitle = new PeerTitle();
  peerTitle.update({peerId: args.monoforumThreadId || args.peerId, onlyFirstName: true, limitSymbols: 20});
  const inlineStars = document.createElement('span');
  inlineStars.append(Icon('star', 'inline-icon', 'inline-icon-left'), numberThousandSplitterForStars(+args.starsCharged));
  const text = i18n('PaidMessages.UserPaysForMessagesNotice', [peerTitle.element, inlineStars]);
  text.classList.add(`pinned-${className}-text`, 'text-overflow-no-wrap');
  body.append(text, TopbarPlate.PrimaryButton({modifier: className, onClick: async() => {
    await openRemoveFeePopup({
      parentPeerId: args.monoforumThreadId ? args.peerId : undefined,
      peerId: args.monoforumThreadId || args.peerId,
      managers: chat.managers
    });
    hide();
  }, children: i18n('PaidMessages.RemoveFee')}));
  return body;
}

export default function createChatRemoveFeePlate(topbar, chat, managers) {
  let args;
  let body;
  function hide() {
    plate.setHidden(true);
    args = undefined;
    update();
  }
  function update() {
    if(body) body.replaceChildren(createBody(args, chat, hide));
  }
  const plate = createTopbarPlate({
    modifier: className,
    height: 74,
    onVisibilityChange: () => topbar.setFloating(),
    render: () => {
      body = document.createElement('div');
      update();
      return body;
    }
  });
  const show = (next) => {
    args = next;
    update();
    plate.setHidden(false);
  };
  const setPeerId = async(peerId) => {
    if(chat.isMonoforum && chat.canManageDirectMessages && chat.monoforumThreadId) {
      const {ackedChat, ackedDialog} = await namedPromises({
        ackedChat: managers.acknowledged.appChatsManager.getChat(peerId.toChatId()),
        ackedDialog: managers.acknowledged.monoforumDialogsStorage.getDialogByParent(peerId, chat.monoforumThreadId)
      });
      return {
        cached: ackedChat.cached && ackedDialog.cached,
        result: callbackify(Promise.all([ackedChat.result, ackedDialog.result]), ([chatPeer, dialog]) => {
          const starsCharged = chatPeer?._ === 'channel' && +chatPeer.send_paid_messages_stars;
          if(!starsCharged || dialog?.pFlags?.nopaid_messages_exception) return hide;
          return () => show({peerId, starsCharged, monoforumThreadId: chat.monoforumThreadId});
        })
      };
    }
    if(!peerId.isUser()) return {cached: true, result: Promise.resolve(hide)};
    const ackedFullUser = await managers.acknowledged.appProfileManager.getProfile(peerId.toUserId());
    return {
      cached: ackedFullUser.cached,
      result: callbackify(ackedFullUser.result, (fullUser) => {
        const starsCharged = +fullUser?.settings?.charge_paid_message_stars;
        return starsCharged ? () => show({peerId, starsCharged}) : hide;
      })
    };
  };
  return {...plate, setPeerId, hide};
}

export async function openRemoveFeePopup({peerId, parentPeerId, managers, requirePayment}) {
  const userId = peerId.toUserId();
  const revenue = !requirePayment ? await managers.appUsersManager.getPaidMessagesRevenue({userId, parentPeerId}) : undefined;
  const shouldRefund = await confirmationPopup({
    titleLangKey: requirePayment ? 'PaidMessages.ChargeFee' : 'PaidMessages.RemoveFee',
    descriptionLangKey: requirePayment ? 'PaidMessages.ChargeFeeWarning' : 'PaidMessages.RemoveFeeWarning',
    descriptionLangArgs: [await wrapPeerTitle({peerId, onlyFirstName: true})],
    checkbox: revenue ? {text: 'PaidMessages.RemoveFeeRefund', textArgs: [i18n('Stars', [revenue])]} : undefined,
    button: {langKey: 'Confirm'}
  });
  await managers.appUsersManager.toggleNoPaidMessagesException({userId, refundCharged: shouldRefund, parentPeerId, requirePayment});
}
