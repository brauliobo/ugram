import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import {i18n} from '@lib/langPack';
import confirmationPopup from '@components/confirmationPopup';
import Icon from '@components/icon';
import ReplyMarkupLayout from '@components/chat/bubbleParts/replyMarkupLayout';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import SuggestedPostAcceptWithTimePopup from '@components/chat/bubbleParts/suggestedPostAcceptWithTimePopup';
import {getFormattedCommission} from '@components/chat/bubbleParts/suggestedPostAcceptWithTimePopup/useFormattedCommission';
import SuggestedPostRejectPopup from '@components/chat/bubbleParts/suggestedPostRejectPopup';
import backend from '@backend';
import {CurrencyAmountKind} from '@backend/model';
import {SUGGESTED_POST_WAIT_FOR_REWARD_HOURS} from '@backend/constants';

export default function SuggestedPostReplyMarkupContent() {
  const element = document.createElement('div');
  let props = {};
  const onAcceptClick = async() => {
    const canManageDirectMessages = backend.model.peer.canManageDirectMessages(
      await backend.peers.get(props.message.peerId),
      backend.peers.peek
    );
    const suggestedPost = backend.model.message.suggestedPost(props.message);
    const stars = backend.model.payment.amountKind(suggestedPost?.price) === CurrencyAmountKind.STARS && +suggestedPost.price.amount || undefined;
    let scheduleDate = suggestedPost?.scheduleDate || undefined;
    if(scheduleDate * 1000 < Date.now())
      scheduleDate = undefined;
    if(canManageDirectMessages && !scheduleDate) {
      new SuggestedPostAcceptWithTimePopup({
        message: props.message,
        offeredStars: stars,
        peerId: props.chat.peerId
      }).show();
      return;
    }
    try {
      const commission = await getFormattedCommission();
      await confirmationPopup({
        button: {langKey: 'SuggestedPosts.Accept'},
        className: 'suggested-post-popup',
        descriptionLangArgs: [
          await wrapPeerTitle({onlyFirstName: true, peerId: backend.model.message.senderPeerId(props.message)}),
          ...(canManageDirectMessages && stars ? [
            i18n('Stars', [numberThousandSplitterForStars((stars * commission.commission).toFixed(2))]),
            commission.formattedCommission,
            SUGGESTED_POST_WAIT_FOR_REWARD_HOURS
          ] : [])
        ],
        descriptionLangKey: canManageDirectMessages ?
          stars ? 'SuggestedPosts.AcceptOfferDescription.ForAdminPaid' : 'SuggestedPosts.AcceptOfferDescription.ForAdmin' :
          'SuggestedPosts.AcceptOfferDescription.ForSubscriber',
        titleLangKey: 'SuggestedPosts.AcceptOffer'
      });
      await backend.forums.reviewSuggestedPost({
        messageId: backend.model.message.id(props.message),
        parentPeerId: props.message.peerId
      });
    }
    catch {}
  };
  const onRejectClick = () => {
    new SuggestedPostRejectPopup({
      messageId: backend.model.message.id(props.message),
      peerId: props.message.peerId
    }).show();
  };
  const onSuggestChangesClick = () => props.chat.input.initSuggestPostChange(backend.model.message.id(props.message));
  element.feedProps = (nextProps) => {
    props = {...props, ...nextProps};
    const firstRow = ReplyMarkupLayout.Row({children: [
      ReplyMarkupLayout.Button({
        children: [Icon('crossround_filled'), i18n('SuggestedPosts.Reject')],
        onClick: onRejectClick,
        textClass: 'reply-markup-suggested-action'
      }),
      ReplyMarkupLayout.Button({
        children: [Icon('checkround_filled'), i18n('SuggestedPosts.Accept')],
        onClick: onAcceptClick,
        textClass: 'reply-markup-suggested-action'
      })
    ]});
    const secondRow = ReplyMarkupLayout.Row({children: ReplyMarkupLayout.Button({
      children: [Icon('newchat_filled'), i18n('SuggestedPosts.SuggestChanges')],
      onClick: onSuggestChangesClick,
      textClass: 'reply-markup-suggested-action'
    })});
    element.replaceChildren(ReplyMarkupLayout({children: [firstRow, secondRow]}));
  };
  return element;
}
