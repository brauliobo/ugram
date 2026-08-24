import { Show } from 'solid-js';
import LottieAnimation from '@components/lottieAnimation';
import classNames from '@helpers/string/classNames';
import lottieLoader from '@lib/lottie/lottieLoader';
import styles from '@components/mediaHeader.module.scss';
/**
 * Compound header used by auth cards, intro popups, and other "icon → title →
 * subtitle" surfaces. Each piece is a sub-component with its own props, so a
 * caller picks only what they need:
 *
 * ```tsx
 * <MediaHeader>
 *   <MediaHeader.Sticker name="key" size={120} />
 *   <MediaHeader.Title>{i18n('Login.Title')}</MediaHeader.Title>
 *   <MediaHeader.Subtitle>{i18n('Login.StartText')}</MediaHeader.Subtitle>
 * </MediaHeader>
 * ```
 *
 * `MediaHeader.Sticker` accepts either a built-in lottie asset (`name`) or a
 * custom JSX element (`element`) — useful for SVG logos, canvases, monkey
 * components, etc. Cards that need an imperative ref to the slot can pass a
 * stable container element via `element`.
 */
function MediaHeader(props) {
    return (<div class={classNames(styles.container, props.marginBottom && styles.marginBottom, props.class)}>
      {props.children}
    </div>);
}
MediaHeader.Sticker = function MediaHeaderSticker(props) {
    var _a, _b;
    const size = () => props.size || 130;
    if (props.element) {
        (_a = props.onReady) === null || _a === void 0 ? void 0 : _a.call(props);
    }
    return (<div class={classNames(styles.sticker, props.class)} style={{ '--sticker-size': size() + 'px' }} ref={props.ref}>
      <Show when={props.name} fallback={typeof (props.element) === 'function' ? props.element() : props.element}>
        <LottieAnimation class={styles.lottie} size={size()} lottieLoader={lottieLoader} restartOnClick={(_b = props.restartOnClick) !== null && _b !== void 0 ? _b : true} name={props.name} onPromise={(promise) => {
            promise.then(props.onReady);
        }}/>
      </Show>
    </div>);
};
MediaHeader.Title = function MediaHeaderTitle(props) {
    return (<div class={classNames(styles.title, 'text-center text-overflow-wrap', props.class)}>
      {props.children}
    </div>);
};
MediaHeader.Subtitle = function MediaHeaderSubtitle(props) {
    return (<div class={classNames(styles.subtitle, props.secondary && styles.secondary, 'text-center', props.class)}>
      {props.children}
    </div>);
};
export default MediaHeader;
