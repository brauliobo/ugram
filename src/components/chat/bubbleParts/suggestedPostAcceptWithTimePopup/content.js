import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import {i18n} from '@lib/langPack';
import ripple from '@components/ripple';
import PeerTitle from '@components/peerTitle';
import {createNativeSpace} from '@components/chat/bubbleParts/nativeDom';
import {createPublishTimeField} from '@components/chat/suggestPostPopup/publishTimeFieldNative';
import styles from '@components/chat/bubbleParts/suggestedPostAcceptWithTimePopup/styles.module.scss';
import {formatSuggestedPostCommission, getFormattedCommission} from '@components/chat/bubbleParts/suggestedPostAcceptWithTimePopup/useFormattedCommission';
import backend from '@backend';
import {SUGGESTED_POST_WAIT_FOR_REWARD_HOURS} from '@backend/constants';

function createPeerTitle(peerId) {
  const title = new PeerTitle();
  void title.update({peerId});
  return title.element;
}

export default function SuggestedPostAcceptWithTimePopupContent() {
  const element = document.createElement('div');
  let props = {};
  let publishTimestamp;
  let isFinishing = false;
  let commission = formatSuggestedPostCommission(backend.session.peekLimits());
  const description = document.createElement('div');
  description.className = styles.Description;
  const updateDescription = () => {
    description.replaceChildren(props.offeredStars ? i18n('SuggestedPosts.AcceptOfferDescription.ForAdminPaid', [
      createPeerTitle(backend.model.message.senderPeerId(props.message)),
      i18n('Stars', [numberThousandSplitterForStars(props.offeredStars * commission.commission)]),
      commission.formattedCommission,
      String(SUGGESTED_POST_WAIT_FOR_REWARD_HOURS)
    ]) : i18n('SuggestedPosts.AcceptOfferDescription.ForAdmin', [createPeerTitle(backend.model.message.senderPeerId(props.message))]));
  };
  const render = () => {
    const publishTime = createPublishTimeField({
      noTimeLangKey: 'SuggestedPosts.PublishingTime.PublishNow',
      onChange: (value) => publishTimestamp = value
    });
    const button = document.createElement('button');
    updateDescription();
    button.className = 'btn-primary btn-color-primary btn-large';
    button.type = 'button';
    button.append(i18n('SuggestedPosts.Accept'));
    ripple(button);
    button.addEventListener('click', () => {
      if(isFinishing)
        return;
      isFinishing = true;
      backend.forums.reviewSuggestedPost({
        messageId: backend.model.message.id(props.message),
        parentPeerId: props.peerId,
        scheduleDate: publishTimestamp
      });
      props.onFinish();
    });
    element.replaceChildren(
      createNativeSpace('0.5rem'),
      description,
      createNativeSpace('1.5rem'),
      publishTime.element,
      createNativeSpace('2rem'),
      button,
      createNativeSpace('0.5rem')
    );
  };
  element.feedProps = (nextProps) => {
    props = {...props, ...nextProps};
    render();
    void getFormattedCommission().then((value) => {
      commission = value;
      updateDescription();
    });
  };
  return element;
}
