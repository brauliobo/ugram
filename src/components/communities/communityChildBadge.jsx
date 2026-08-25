import {createMemo, Show} from 'solid-js';
import getLinkedCommunityId from '@appManagers/utils/communities/getLinkedCommunityId';
import {IconTsx} from '@components/iconTsx';
import {i18n} from '@lib/langPack';
import classNames from '@helpers/string/classNames';
import {usePeer} from '@helpers/solid/peers';
import styles from '@components/communities/communityDialog.module.scss';
import rootScope from '@lib/rootScope';
export default function CommunityChildBadge(props) {
    const peer = usePeer(() => props.peerId);
    const communityId = createMemo(() => getLinkedCommunityId(peer()));
    const openCommunity = (event) => {
        event.preventDefault();
        event.stopPropagation();
        const id = communityId();
        if(id) {
            rootScope.dispatchEvent('open_community_forum', {
                childPeerId: props.peerId,
                communityId: id
            });
        }
    };
    return (<Show when={communityId()}>
      <button type="button" class={/* @once */classNames(styles.ChildBadge, 'dialog-avatar-corner-badge')} data-dialog-list-action="true" aria-label={i18n('Community.Chats').textContent} on:mousedown={(event) => event.stopPropagation()} on:keydown={(event) => event.stopPropagation()} on:click={openCommunity}>
        <span class={styles.ChildBadgeHitArea} aria-hidden="true"/>
        <IconTsx icon="down"/>
      </button>
    </Show>);
}
