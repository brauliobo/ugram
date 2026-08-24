import { Show } from 'solid-js';
import { i18n } from '@lib/langPack';
import lottieLoader from '@lib/lottie/lottieLoader';
import defineSolidElement from '@lib/solidjs/defineSolidElement';
import LottieAnimation from '@components/lottieAnimation';
import ripple from '@components/ripple';
import styles from '@components/emptySearchPlaceholder/styles.module.scss';
ripple;
if (import.meta.hot)
    import.meta.hot.accept();
const EmptySearchPlaceholder = defineSolidElement({
    name: 'empty-search-placeholder',
    component: (props) => {
        props.element.classList.add(styles.Container);
        return (<>
        <LottieAnimation class={styles.LottieAnimation} size={156} lottieLoader={lottieLoader} restartOnClick name="UtyanSearch"/>

        <div class={styles.NoResults}>
          <div class={styles.NoResultsTitle}>{i18n('NoResultsTitle')}</div>
          <div class={styles.NoResultsSubtitle}>{i18n('NoResultsSubtitle')}</div>
        </div>


        <Show when={props.onAllChats}>
          <button use:ripple class={`btn primary ${styles.ActionButton}`} onClick={props.onAllChats}>
            {i18n('SearchInAllChats')}
          </button>
        </Show>
      </>);
    }
});
export default EmptySearchPlaceholder;
