import { createRenderEffect, createSignal, mergeProps, onCleanup, Show } from 'solid-js';
import { useLockScreenHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import styles from '@components/passcodeLock/passwordMonkeyTsx.module.scss';
const PasswordMonkeyTsx = (inProps) => {
    const props = mergeProps({ size: 100 }, inProps);
    const { PasswordMonkey } = useLockScreenHotReloadGuard();
    const [monkey, setMonkey] = createSignal();
    const [monkeyLoaded, setMonkeyLoaded] = createSignal(false);
    createRenderEffect(() => {
        const monkey = new PasswordMonkey(props.passwordInputField, props.size);
        monkey.load().then(() => setMonkeyLoaded(true));
        setMonkey(monkey);
        onCleanup(() => {
            monkey.remove();
        });
    });
    return (<div ref={props.ref} class={styles.PasswordMonkey} classList={{
            [styles.hidden]: props.hidden
        }} style={{ '--size': props.size + 'px' }}>
      {monkey().container}

      {/* Prevent the monkey blinking when reloading the page */}
      <Show when={!monkeyLoaded()}>
        <img class={styles.MonkeyImage} src="assets/img/password-monkey-closed.png"/>
      </Show>
    </div>);
};
export default PasswordMonkeyTsx;
