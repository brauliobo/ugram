import {formatFullSentTime} from '@helpers/date';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import {i18n} from '@lib/langPack';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import rootScope from '@lib/rootScope';
import PeerTitle from '@components/peerTitle';
import styles from '@components/chat/bubbleParts/suggestedPostActionContent.module.scss';
import {SUGGESTED_POST_WAIT_FOR_REWARD_HOURS} from '@appManagers/constants';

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
    const suggestedPost = props.message._ === 'message' ? props.message.suggested_post : undefined;
    const action = props.action;
    const savedPeerId = props.message.saved_peer_id && getPeerId(props.message.saved_peer_id);
    const chargedPeerId = savedPeerId !== rootScope.myId ? savedPeerId : undefined;
    const wasPublished = action?._ === 'messageActionSuggestedPostApproval' && action.schedule_date && action.schedule_date * 1000 <= Date.now();
    const label = document.createElement('div');
    label.className = styles.Label;
    if(suggestedPost && props.message.reply_to) {
      label.append(i18n(props.fromPeerTitle ? 'SuggestedPosts.SuggestedAChange' : 'SuggestedPosts.YouSuggestedAChange', props.fromPeerTitle ? [props.fromPeerTitle] : undefined));
    }
    else if(suggestedPost) {
      label.append(i18n(props.fromPeerTitle ? 'SuggestedPosts.SuggestedAPost' : 'SuggestedPosts.YouSuggestedAPost', props.fromPeerTitle ? [props.fromPeerTitle] : undefined));
    }
    else if(action?._ === 'messageActionSuggestedPostRefund') {
      label.append(i18n('SuggestedPosts.Refund', [createPeerTitle(savedPeerId, true)]));
    }
    else if(action?._ === 'messageActionSuggestedPostApproval' && action.pFlags?.balance_too_low) {
      label.append(i18n('SuggestedPosts.BalanceTooLow', [wrapEmojiText('❌')]));
    }
    else if(action?._ === 'messageActionSuggestedPostApproval' && action.pFlags?.rejected) {
      label.append(i18n(props.fromPeerTitle ? 'SuggestedPosts.RejectedAPost' : 'SuggestedPosts.YouRejectedAPost', props.fromPeerTitle ? [wrapEmojiText('❌'), props.fromPeerTitle] : [wrapEmojiText('❌')]));
    }
    else if(action?._ === 'messageActionSuggestedPostApproval') {
      label.append(i18n('SuggestedPosts.AgreementReached', [createEmoji('🤝')]));
    }
    else if(action?._ === 'messageActionSuggestedPostSuccess') {
      label.append(i18n('SuggestedPosts.PostSuccess', [
        createEmoji('✅'),
        i18n('Stars', [numberThousandSplitterForStars(action.price.amount)])
      ]));
    }
    element.replaceChildren(label);

    if(suggestedPost?.price || suggestedPost?.schedule_date) {
      const grid = document.createElement('div');
      grid.className = styles.Grid;
      if(suggestedPost.price) {
        const priceLabel = document.createElement('div');
        const priceValue = document.createElement('div');
        priceLabel.className = styles.GridLabel;
        priceValue.className = styles.GridValue;
        priceLabel.append(i18n('SuggestedPosts.Price'));
        priceValue.append(i18n(suggestedPost.price._ === 'starsTonAmount' ? 'SuggestedPosts.TONAmount' : 'Stars', [numberThousandSplitterForStars(suggestedPost.price.amount)]));
        grid.append(priceLabel, priceValue);
      }
      if(suggestedPost.schedule_date) {
        const timeLabel = document.createElement('div');
        const timeValue = document.createElement('div');
        timeLabel.className = styles.GridLabel;
        timeValue.className = styles.GridValue;
        timeLabel.append(i18n('SuggestedPosts.Time'));
        timeValue.append(formatFullSentTime(suggestedPost.schedule_date));
        grid.append(timeLabel, timeValue);
      }
      element.append(grid);
    }

    if(action?._ === 'messageActionSuggestedPostApproval' && action.reject_comment) {
      const comment = document.createElement('div');
      comment.className = `${styles.Subtitle} ${styles.center}`;
      comment.textContent = `"${action.reject_comment}"`;
      element.append(comment);
    }

    if(action?._ !== 'messageActionSuggestedPostApproval' || action.pFlags?.balance_too_low || action.pFlags?.rejected)
      return;
    appendSubtitle(element, wasPublished ? 'SuggestedPosts.AgreementReached.Published' : 'SuggestedPosts.AgreementReached.ToBePublished', [createEmoji('📅'), formatFullSentTime(action.schedule_date)]);
    if(!action.price)
      return;
    const chargedPrice = i18n(action.price._ === 'starsTonAmount' ? 'SuggestedPosts.TONAmount' : 'Stars', [numberThousandSplitterForStars(action.price.amount)]);
    appendSubtitle(element, chargedPeerId ? 'SuggestedPosts.AgreementReached.HasBeenCharged' : 'SuggestedPosts.AgreementReached.YouHaveBeenCharged', chargedPeerId ?
      [createEmoji('💰'), createPeerTitle(chargedPeerId, true), chargedPrice] :
      [createEmoji('💰'), chargedPrice]);
    appendSubtitle(element, 'SuggestedPosts.AgreementReached.WillReceive', [createEmoji('⏳'), createPeerTitle(props.message.peerId), String(SUGGESTED_POST_WAIT_FOR_REWARD_HOURS)]);
    appendSubtitle(element, 'SuggestedPosts.AgreementReached.WillBeRefunded', [createEmoji('🔄'), createPeerTitle(props.message.peerId), String(SUGGESTED_POST_WAIT_FOR_REWARD_HOURS)]);
  };
  return element;
}
