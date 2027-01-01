import {formatFullSentTime} from '@helpers/date';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import {i18n} from '@lib/langPack';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import PeerTitle from '@components/peerTitle';
import styles from '@components/chat/bubbleParts/suggestedPostActionContent.module.scss';
import backend from '@backend';
import {CurrencyAmountKind, MessageActionKind, ReplyHeaderKind} from '@backend/model';
import {SUGGESTED_POST_WAIT_FOR_REWARD_HOURS} from '@backend/constants';

const LIMIT_SYMBOLS = 20;

function createEmoji(text) {
  const element = document.createElement('span');
  element.append(wrapEmojiText(text));
  return element;
}

function createPeerTitle(peerId, onlyFirstName = false) {
  const title = new PeerTitle();
  void title.update({limitSymbols: LIMIT_SYMBOLS, onlyFirstName, peerId});
  return title.element;
}

function appendSubtitle(element, key, args) {
  const subtitle = i18n(key, args);
  subtitle.classList.add(styles.Subtitle);
  element.append(subtitle);
}

export default function SuggestedPostActionContent() {
  const element = document.createElement('div');
  element.className = styles.Container;
  element.feedProps = (props) => {
    const msgModel = backend.model.message;
    const suggestedPost = msgModel.isRegular(props.message) ? msgModel.suggestedPost(props.message) : undefined;
    const action = props.action;
    const actionKind = action ? msgModel.actionKind(action) : undefined;
    const actionDetails = action ? msgModel.actionDetails(action) : undefined;
    const isApproval = actionKind === MessageActionKind.SUGGESTED_POST_APPROVAL;
    const savedPeerId = msgModel.savedPeerId(props.message);
    const chargedPeerId = savedPeerId !== backend.session.peekMyId() ? savedPeerId : undefined;
    const wasPublished = isApproval && actionDetails.scheduleDate && actionDetails.scheduleDate * 1000 <= Date.now();
    const label = document.createElement('div');
    label.className = styles.Label;
    if(suggestedPost && msgModel.replyHeaderKind(props.message) !== ReplyHeaderKind.NONE) {
      label.append(i18n(props.fromPeerTitle ? 'SuggestedPosts.SuggestedAChange' : 'SuggestedPosts.YouSuggestedAChange', props.fromPeerTitle ? [props.fromPeerTitle] : undefined));
    }
    else if(suggestedPost) {
      label.append(i18n(props.fromPeerTitle ? 'SuggestedPosts.SuggestedAPost' : 'SuggestedPosts.YouSuggestedAPost', props.fromPeerTitle ? [props.fromPeerTitle] : undefined));
    }
    else if(actionKind === MessageActionKind.SUGGESTED_POST_REFUND) {
      label.append(i18n('SuggestedPosts.Refund', [createPeerTitle(savedPeerId, true)]));
    }
    else if(isApproval && msgModel.isActionBalanceTooLow(action)) {
      label.append(i18n('SuggestedPosts.BalanceTooLow', [wrapEmojiText('❌')]));
    }
    else if(isApproval && msgModel.isActionRejected(action)) {
      label.append(i18n(props.fromPeerTitle ? 'SuggestedPosts.RejectedAPost' : 'SuggestedPosts.YouRejectedAPost', props.fromPeerTitle ? [wrapEmojiText('❌'), props.fromPeerTitle] : [wrapEmojiText('❌')]));
    }
    else if(isApproval) {
      label.append(i18n('SuggestedPosts.AgreementReached', [createEmoji('🤝')]));
    }
    else if(actionKind === MessageActionKind.SUGGESTED_POST_SUCCESS) {
      label.append(i18n('SuggestedPosts.PostSuccess', [
        createEmoji('✅'),
        i18n('Stars', [numberThousandSplitterForStars(action.price.amount)])
      ]));
    }
    element.replaceChildren(label);

    if(suggestedPost?.price || suggestedPost?.scheduleDate) {
      const grid = document.createElement('div');
      grid.className = styles.Grid;
      if(suggestedPost.price) {
        const priceLabel = document.createElement('div');
        const priceValue = document.createElement('div');
        priceLabel.className = styles.GridLabel;
        priceValue.className = styles.GridValue;
        priceLabel.append(i18n('SuggestedPosts.Price'));
        priceValue.append(i18n(backend.model.payment.amountKind(suggestedPost.price) === CurrencyAmountKind.TON ? 'SuggestedPosts.TONAmount' : 'Stars', [numberThousandSplitterForStars(suggestedPost.price.amount)]));
        grid.append(priceLabel, priceValue);
      }
      if(suggestedPost.scheduleDate) {
        const timeLabel = document.createElement('div');
        const timeValue = document.createElement('div');
        timeLabel.className = styles.GridLabel;
        timeValue.className = styles.GridValue;
        timeLabel.append(i18n('SuggestedPosts.Time'));
        timeValue.append(formatFullSentTime(suggestedPost.scheduleDate));
        grid.append(timeLabel, timeValue);
      }
      element.append(grid);
    }

    if(isApproval && actionDetails.rejectComment) {
      const comment = document.createElement('div');
      comment.className = `${styles.Subtitle} ${styles.center}`;
      comment.textContent = `"${actionDetails.rejectComment}"`;
      element.append(comment);
    }

    if(!isApproval || msgModel.isActionBalanceTooLow(action) || msgModel.isActionRejected(action))
      return;
    appendSubtitle(element, wasPublished ? 'SuggestedPosts.AgreementReached.Published' : 'SuggestedPosts.AgreementReached.ToBePublished', [createEmoji('📅'), formatFullSentTime(actionDetails.scheduleDate)]);
    if(!action.price)
      return;
    const chargedPrice = i18n(backend.model.payment.amountKind(action.price) === CurrencyAmountKind.TON ? 'SuggestedPosts.TONAmount' : 'Stars', [numberThousandSplitterForStars(action.price.amount)]);
    appendSubtitle(element, chargedPeerId ? 'SuggestedPosts.AgreementReached.HasBeenCharged' : 'SuggestedPosts.AgreementReached.YouHaveBeenCharged', chargedPeerId ?
      [createEmoji('💰'), createPeerTitle(chargedPeerId, true), chargedPrice] :
      [createEmoji('💰'), chargedPrice]);
    appendSubtitle(element, 'SuggestedPosts.AgreementReached.WillReceive', [createEmoji('⏳'), createPeerTitle(props.message.peerId), String(SUGGESTED_POST_WAIT_FOR_REWARD_HOURS)]);
    appendSubtitle(element, 'SuggestedPosts.AgreementReached.WillBeRefunded', [createEmoji('🔄'), createPeerTitle(props.message.peerId), String(SUGGESTED_POST_WAIT_FOR_REWARD_HOURS)]);
  };
  return element;
}
