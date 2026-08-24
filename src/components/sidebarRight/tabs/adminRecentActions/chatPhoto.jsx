import PhotoTsx from '@components/wrappers/photoTsx';
import styles from '@components/sidebarRight/tabs/adminRecentActions/chatPhoto.module.scss';
const boxSize = 120;
export const ChatPhoto = (props) => {
    return (<div class={styles.Container} classList={{
            [styles.forum]: props.isForum,
            [styles.rounded]: props.rounded
        }}>
      <PhotoTsx class={styles.Photo} photo={props.photo} boxWidth={boxSize} boxHeight={boxSize} withoutPreloader/>
    </div>);
};
