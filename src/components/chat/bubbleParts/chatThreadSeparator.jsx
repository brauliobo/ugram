import { batch, createEffect, createMemo, createRoot, createSignal, onCleanup } from 'solid-js';
import { createStore } from 'solid-js/store';
import { Portal } from 'solid-js/web';
import clamp from '@helpers/number/clamp';
import { attachHotClassName } from '@helpers/solid/classname';
import defineSolidElement from '@lib/solidjs/defineSolidElement';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import { IconTsx } from '@components/iconTsx';
import styles from '@components/chat/bubbleParts/chatThreadSeparator.module.scss';
if (import.meta.hot)
    import.meta.hot.accept();
const PADDING = 2;
const SEPARATOR_HEIGHT = 30; // it's actually 29, but let's have it rounded up)
const LIMIT_SYMBOLS = 15;
const getThreshold = () => new Array(SEPARATOR_HEIGHT + 1).fill(0).map((_, idx) => idx / SEPARATOR_HEIGHT);
const createIntersectorRoot = (rootElement) => createRoot((dispose) => {
    const map = new Map();
    const observer = new IntersectionObserver((entries) => {
        batch(() => entries.forEach(entry => {
            const element = entry.target;
            if (!map.has(element))
                return;
            const targetMapValue = map.get(element);
            const [, setState] = targetMapValue.signal;
            const floating = entry.boundingClientRect.bottom < entry.rootBounds.top;
            setState({ floating });
            const sortedMapValues = Array.from(map.values()).sort((a, b) => a.index - b.index);
            const n = sortedMapValues.length;
            for (let i = 0; i < n - 1; i++) {
                const [, setCurrent] = sortedMapValues[i].signal;
                const [next] = sortedMapValues[i + 1].signal;
                setCurrent({ hidden: next.floating });
                if (sortedMapValues[i + 1] === targetMapValue) {
                    setCurrent({
                        nextIntersectionRatio: entry.boundingClientRect.bottom < entry.rootBounds.bottom ? entry.intersectionRatio : 1
                    });
                }
            }
        }));
    }, {
        root: rootElement,
        rootMargin: `-${2 * PADDING + 2 * SEPARATOR_HEIGHT}px 0px 0px 0px`,
        threshold: getThreshold()
    });
    let cleaned = false;
    onCleanup(() => {
        cleaned = true;
        observer.disconnect();
    });
    return {
        observe(element, index) {
            setTimeout(() => {
                if (!cleaned)
                    observer.observe(element);
            }, 0);
            const [state, setState] = createStore({ floating: false, hidden: false });
            map.set(element, {
                index,
                signal: [state, setState]
            });
            return state;
        },
        unobserve(element) {
            observer.unobserve(element);
            map.delete(element);
        },
        count: 0,
        dispose
    };
});
function useIntersector({ bubbles, element, index }) {
    var _a;
    const root = (_a = bubbles.separatorIntersectorRoot) !== null && _a !== void 0 ? _a : (bubbles.separatorIntersectorRoot = createIntersectorRoot(bubbles.scrollable.container));
    root.count++;
    onCleanup(() => {
        root.count--;
        if (root.count <= 0) {
            root.dispose();
            bubbles.separatorIntersectorRoot = undefined;
        }
    });
    return createMemo(() => {
        const el = element();
        if (!el)
            return {};
        const state = root.observe(el, index());
        onCleanup(() => root.unobserve(el));
        return state;
    });
}
const ChatThreadSeparator = defineSolidElement({
    name: 'chat-thread-separator',
    component: (props) => {
        const { appImManager, PeerTitleTsx } = useHotReloadGuard();
        attachHotClassName(props.element, styles.Container);
        let clickTriggerEl;
        let scaledEl;
        const [serviceMsg, setServiceMsg] = createSignal();
        const state = useIntersector({
            bubbles: props.bubbles,
            element: serviceMsg,
            index: () => props.index
        });
        const onClick = () => {
            const isMonoforum = props.chat.isMonoforum;
            appImManager.setPeer({
                peerId: isMonoforum ? props.chat.peerId : props.peerId,
                monoforumThreadId: isMonoforum ? props.peerId : undefined,
                threadId: props.threadId,
                lastMsgId: props.lastMsgId === props.threadId ? undefined : props.lastMsgId
            });
        };
        const scale = createMemo(() => { var _a; return clamp(((_a = state().nextIntersectionRatio) !== null && _a !== void 0 ? _a : 1), 0, 1); });
        const isScaling = createMemo(() => scale() < 1);
        createEffect(() => {
            if (!isScaling() || !scaledEl)
                return;
            const emojiElements = Array.from(scaledEl.querySelectorAll('custom-emoji-element'))
                .filter(emojiElement => !(emojiElement === null || emojiElement === void 0 ? void 0 : emojiElement.paused));
            emojiElements.forEach((emojiElement) => {
                emojiElement.pause();
            });
            onCleanup(() => {
                emojiElements.forEach((emojiElement) => {
                    emojiElement.play();
                });
            });
        });
        const InnerPeerTitle = (thisProps) => {
            return (<PeerTitleTsx ref={thisProps.ref} class={styles.PeerTitle} peerId={props.peerId} threadId={props.threadId} withIcons={!!props.threadId} limitSymbols={LIMIT_SYMBOLS} onlyFirstName={true}/>);
        };
        return (<>
        <div ref={setServiceMsg} class={styles.ServiceMsg} classList={{
                [styles.hidden]: state().floating
            }} onClick={onClick}>
          <InnerPeerTitle ref={clickTriggerEl}/>
          <IconTsx icon='arrowhead' class={styles.ArrowIcon}/>
        </div>

        <Portal mount={props.bubbles.floatingSeparatorsContainer}>
          <div class={styles.ServiceMsg} classList={{
                [styles.hidden]: !state().floating || state().hidden,
                [styles.floating]: true
            }} style={{
                '--top': `${SEPARATOR_HEIGHT + 2 * PADDING}px`,
                '--scale': scale()
            }} onClick={onClick}>
            <InnerPeerTitle ref={scaledEl}/>
            <IconTsx icon='arrowhead' class={styles.ArrowIcon}/>
          </div>
        </Portal>

        <div class={`${styles.Separator} ${styles.SeparatorLeft}`} classList={{
                [styles.center]: state().floating
            }}/>
        <div class={`${styles.Separator} ${styles.SeparatorRight}`} classList={{
                [styles.center]: state().floating
            }}/>
      </>);
    }
});
export default ChatThreadSeparator;
