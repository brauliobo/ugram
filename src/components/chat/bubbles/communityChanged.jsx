import { createEffect, createResource, onCleanup, Show } from 'solid-js';
import Button from '@components/button';
import CommunityAvatar from '@components/communities/communityAvatar';
import { getCommunityServiceTitle } from '@components/wrappers/getCommunityServiceMessageKey';
import wrapMessageActionTextNew from '@components/wrappers/messageActionTextNew';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import { useCommunity } from '@stores/communities';
import styles from '@components/chat/bubbles/communityChanged.module.scss';
export function CommunityChangedBubble(props) {
    const viewButton = Button('bubble-service-button', {
        noRipple: true,
        text: 'Community.CommunityAdded.View'
    });
    onCleanup(attachClickEvent(viewButton, props.onViewClick));
    return (<div class={styles.Content}>
      <CommunityAvatar class={styles.Avatar} community={props.community} size={80} decorationFill="white"/>
      <span class={styles.Text}>{props.text}</span>
      {viewButton}
    </div>);
}
export function CommunityChangedServiceBubble(props) {
    const storedCommunity = useCommunity(() => props.communityId);
    const community = () => storedCommunity() || props.initialCommunity;
    const title = () => getCommunityServiceTitle(community());
    const [text] = createResource(() => { var _a; return `${((_a = community()) === null || _a === void 0 ? void 0 : _a._) || ''}:${title() || ''}`; }, () => wrapMessageActionTextNew(Object.assign(Object.assign({ message: props.message }, props.wrapOptions), { noLinks: !!title() })), { initialValue: props.initialText });
    createEffect(() => {
        props.serviceContainer.classList.toggle('bubble-community-changed', !!title());
    });
    onCleanup(() => {
        props.serviceContainer.classList.remove('bubble-community-changed');
    });
    return (<Show when={title() && community()} fallback={text()}>
      {(community) => (<CommunityChangedBubble community={community()} text={text()} onViewClick={props.onViewClick}/>)}
    </Show>);
}
