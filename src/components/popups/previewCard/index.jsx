import { IconTsx } from '@components/iconTsx';
import { observeResize } from '@components/resizeObserver';
import ripple from '@components/ripple';
import Scrollable from '@components/scrollable2';
import { StaticCheckbox } from '@components/staticCheckbox';
import { keepMe } from '@helpers/keepMe';
import createMiddleware from '@helpers/solid/createMiddleware';
import { I18nTsx } from '@helpers/solid/i18n';
import { requestRAF } from '@helpers/solid/requestRAF';
import classNames from '@helpers/string/classNames';
import { useIsCleaned } from '@hooks/useIsCleaned';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import { batch, createComputed, createEffect, createMemo, createSignal, onCleanup, onMount, Show, Switch, Match } from 'solid-js';
import { Transition } from 'solid-transition-group';
import styles from './previewCard.module.scss';
keepMe(ripple);
export { styles as previewStyles };
/** Make quotes uncollapsible for previewing */
export const processEntities = (entities = []) => {
    return entities.map((entity) => entity._ === 'messageEntityBlockquote' ? (Object.assign(Object.assign({}, entity), { pFlags: Object.assign(Object.assign({}, entity.pFlags), { collapsed: undefined }) })) : entity);
};
const shouldBeCollapsibleFrom = 60;
export const Original = (props) => {
    const { wrapRichText } = useHotReloadGuard();
    const [isCollapsed, setIsCollapsed] = createSignal(false);
    const [originalContentHeight, setOriginalContentHeight] = createSignal();
    const [hasOnEmojifyRaffed, setHasOnEmojifyRaffed] = createSignal(!!props.onEmojify);
    const isCollapsible = createMemo(() => originalContentHeight() > shouldBeCollapsibleFrom);
    const isActuallyCollapsible = createMemo(() => isCollapsible() && !hasOnEmojifyRaffed());
    const isActuallyCollapsed = createMemo(() => isCollapsed() && !props.onEmojify);
    let originalContentRef;
    let originalScrollableRef;
    onMount(() => {
        if (!originalContentRef)
            return;
        // Note that we might be in a <Transition mode='outin'>, which means the content is rendered, and then after some time is added into the DOM
        // So we need to wait for a resize event to get the proper scrollHeight
        const unobserve = observeResize(originalContentRef, () => {
            batch(() => {
                var _a;
                setOriginalContentHeight(originalContentRef.scrollHeight);
                setIsCollapsed(isCollapsible());
                (_a = props.onMeasured) === null || _a === void 0 ? void 0 : _a.call(props);
            });
            unobserve();
        });
        onCleanup(() => unobserve());
    });
    createComputed(() => {
        if (!props.onEmojify) {
            setHasOnEmojifyRaffed(false);
            return;
        }
        const isCleaned = useIsCleaned();
        requestRAF(() => {
            if (isCleaned())
                return;
            setHasOnEmojifyRaffed(true);
        });
    });
    createEffect(() => {
        if (!isActuallyCollapsed() || !originalScrollableRef)
            return;
        originalScrollableRef.scrollTo({ top: 0 });
    });
    return (<>
      <div class={styles.originalHeader} classList={{
            [styles.clickable]: isActuallyCollapsible()
        }} use:ripple={isActuallyCollapsible()} 
    // #click1
    onClick={() => isActuallyCollapsible() && setIsCollapsed((p) => !p)}>
        <Show when={props.title} fallback={<I18nTsx key='AiEditor.Original'/>}>
          {props.title}
        </Show>
        <Transition name='fade-2'>
          <Switch>
            <Match when={props.onEmojify}>
              <EmojifyCheckbox class={styles.originalCheckbox} checked={false} onClick={() => {
            // we want this to trigger after the outer click handler #click1
            requestRAF(() => {
                var _a;
                (_a = props.onEmojify) === null || _a === void 0 ? void 0 : _a.call(props);
            });
        }}/>
            </Match>
            <Match when={isActuallyCollapsible()}>
              <div class={styles.originalArrow} classList={{ [styles.toggled]: isActuallyCollapsed() }}>
                <IconTsx icon='arrowhead' class={styles.originalArrowIcon}/>
              </div>
            </Match>
          </Switch>
        </Transition>
      </div>
      <div class={styles.originalContent} classList={{
            [styles.collapsible]: isCollapsible(),
            [styles.collapsed]: isActuallyCollapsed()
        }} style={{ '--original-content-height': originalContentHeight() + 'px' }}>
        <div ref={originalContentRef}>
          <Scrollable ref={originalScrollableRef} class={styles.richTextScrollable} relative withBorders='manual' hideThumb={isActuallyCollapsed()}>
            <div class={classNames(styles.richTextScrollableContent, !props.interactive && styles.nonInteractive, props.interactive && 'spoilers-container')} dir='auto' ref={(el) => { var _a; return (_a = props.wireContent) === null || _a === void 0 ? void 0 : _a.call(props, el); }}>
              {wrapRichText(props.text.text, {
            textColor: 'primary-text-color',
            entities: processEntities(props.text.entities),
            middleware: createMiddleware().get()
        })}
            </div>
          </Scrollable>
        </div>
        <div class={styles.originalOverlay} classList={{
            [styles.hasTransition]: !props.isAppearing
        }}/>
      </div>
      <Show when={isCollapsible() && !isActuallyCollapsed()}>
        <div class={styles.originalFakeHeight} style={{ '--original-content-height': originalContentHeight() + 'px' }}/>
      </Show>
    </>);
};
export const Divider = () => {
    return <div class={styles.divider}/>;
};
export const EmojifyCheckbox = (props) => {
    return (<div class={classNames(styles.emojifyCheckbox, props.class)} onClick={props.onClick} use:ripple>
      <StaticCheckbox round checked={props.checked}/>
      <I18nTsx key='AiEditor.Emojify'/>
    </div>);
};
