import {onCleanup, onMount} from 'solid-js';
import {mountVue} from '@/vue';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import styles from './userProfileDialogHeader.module.scss';

export default function UserProfileDialogHeader(props) {
  let avatarHost;
  let avatarMount;

  onMount(() => {
    avatarMount = mountVue({
      component: SessionAvatar,
      target: avatarHost,
      props: {
        middleware: props.middleware,
        peerId: props.peerId,
        size: 120,
        withVideo: true
      }
    });
  });
  onCleanup(() => avatarMount?.unmount());

  return (<header class={styles.header} data-testid="user-profile-dialog-header">
    <div ref={avatarHost} class={styles.avatar}/>
    <div class={styles.identity}>
      {props.name}
      {props.status}
    </div>
  </header>);
}
