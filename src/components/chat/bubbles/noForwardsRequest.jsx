import ReplyMarkupLayout from '@components/chat/bubbleParts/replyMarkupLayout';
import ServiceBubbleDescription from '@components/chat/bubbles/serviceBubbleDescription';
import Icon from '@components/icon';
import { i18n } from '@lib/langPack';
export function NoForwardsRequestContent(props) {
    return (<ServiceBubbleDescription>
      <ServiceBubbleDescription.Title>
        {i18n(`EnableSharingRequested${props.peerTitle ? '' : '.You'}`, [props.peerTitle])}
      </ServiceBubbleDescription.Title>
      <ServiceBubbleDescription.List type="check" each={[
            'EnableSharingRequestedList1',
            'EnableSharingRequestedList2',
            'EnableSharingRequestedList3'
        ]}>
        {(key) => i18n(key)}
      </ServiceBubbleDescription.List>
    </ServiceBubbleDescription>);
}
export function NoForwardsRequestReplyMarkup(props) {
    const callback = (accept) => {
        props.chat.managers.appProfileManager.toggleNoForwards(props.message.peerId, !accept, props.message.mid);
    };
    return (<ReplyMarkupLayout>
      <ReplyMarkupLayout.Row>
        <ReplyMarkupLayout.Button textClass="reply-markup-suggested-action" onClick={() => callback(false)}>
          {Icon('crossround_filled')}{/* @once */i18n('EnableSharing.Reject')}
        </ReplyMarkupLayout.Button>
        <ReplyMarkupLayout.Button textClass="reply-markup-suggested-action" onClick={() => callback(true)}>
          {Icon('checkround_filled')}{/* @once */i18n('EnableSharing.Accept')}
        </ReplyMarkupLayout.Button>
      </ReplyMarkupLayout.Row>
    </ReplyMarkupLayout>);
}
