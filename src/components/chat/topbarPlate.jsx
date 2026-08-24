/**
 * Solid replacement for the imperative `PinnedContainer`.
 *
 * Composable namespace component (shape mirrors `tabs.tsx`):
 *
 *   <TopbarPlate modifier="message" hidden={hidden()}>
 *     <TopbarPlate.Body onClick={onFollow}>
 *       <TopbarPlate.Content>
 *         <TopbarPlate.Title>{title}</TopbarPlate.Title>
 *         <TopbarPlate.Subtitle>{subtitle}</TopbarPlate.Subtitle>
 *       </TopbarPlate.Content>
 *       <TopbarPlate.CloseButton onClick={onClose} />
 *     </TopbarPlate.Body>
 *   </TopbarPlate>
 *
 * Class names match the existing `pinned-${modifier}` SCSS so legacy
 * stylesheets (`_chatPinned.scss`) keep working. Anything single-use lives
 * in the consuming plate, not here.
 *
 * `createTopbarPlate(...)` is a bridge for class-based callers (currently
 * `topbar.ts`) that need an imperative controller with `.container` /
 * `.height` / `.isVisible()`. Once the topbar itself is rewritten to TSX
 * the bridge can be dropped — drop `<TopbarPlate>` straight into the JSX.
 */
import { createContext, createSignal, useContext } from 'solid-js';
import { render } from 'solid-js/web';
import classNames from '@helpers/string/classNames';
import Button from '@components/buttonTsx';
import RippleElement from '@components/rippleElement';
const BASE = 'pinned-container';
const PlateContext = createContext();
const useModifier = () => useContext(PlateContext).modifier;
const baseCls = (suffix) => `${BASE}-${suffix}`;
const modCls = (modifier, suffix) => `pinned-${modifier}-${suffix}`;
const TopbarPlate = (props) => {
    return (<PlateContext.Provider value={{ modifier: props.modifier }}>
      <div ref={props.ref} class={classNames(BASE, `pinned-${props.modifier}`, props.hidden && 'hide', props.class)}>
        {props.children}
      </div>
    </PlateContext.Provider>);
};
TopbarPlate.Body = (props) => {
    const modifier = useModifier();
    return (<RippleElement component="div" noRipple={props.noRipple} class={classNames(baseCls('wrapper'), modCls(modifier, 'wrapper'), props.class)} onClick={props.onClick}>
      {props.children}
    </RippleElement>);
};
TopbarPlate.Content = (props) => {
    const modifier = useModifier();
    return (<RippleElement component="div" noRipple={!props.ripple} class={classNames(baseCls('content'), modCls(modifier, 'content'), props.class)}>
      {props.children}
    </RippleElement>);
};
TopbarPlate.Title = (props) => {
    const modifier = useModifier();
    return (<div class={classNames(baseCls('title'), modCls(modifier, 'title'), props.class)}>
      {props.children}
    </div>);
};
TopbarPlate.Subtitle = (props) => {
    const modifier = useModifier();
    return (<div class={classNames(baseCls('subtitle'), modCls(modifier, 'subtitle'), props.class)}>
      {props.children}
    </div>);
};
TopbarPlate.CloseButton = (props) => {
    const modifier = useModifier();
    return (<Button.Icon ref={props.ref} icon="close" class={classNames(baseCls('close'), modCls(modifier, 'close'), props.class)} onClick={props.onClick} noRipple/>);
};
TopbarPlate.ActionButton = (props) => {
    const modifier = useModifier();
    const className = () => classNames(baseCls('action-button'), modCls(modifier, 'action-button'), 'text-overflow-no-wrap', props.leaving && 'is-leaving', props.class);
    return props.as === 'a' ?
        <a ref={props.ref} class={className()} onClick={props.onClick}>
      {props.children}
    </a> :
        <button ref={props.ref} class={className()} onClick={props.onClick}>
      {props.children}
    </button>;
};
TopbarPlate.PrimaryButton = (props) => {
    const modifier = useModifier();
    return (<Button ref={props.ref} class={classNames(baseCls('primary-button'), modCls(modifier, 'primary-button'), props.class)} primaryTransparent onClick={props.onClick}>
      {props.children}
    </Button>);
};
export default TopbarPlate;
/**
 * Mount a `<TopbarPlate>` detached from any parent and return an imperative
 * controller. The consumer takes ownership of `.container` and places it
 * into its own layout.
 */
export const createTopbarPlate = (options) => {
    var _a;
    const [hidden, setHiddenSignal] = createSignal((_a = options.initiallyHidden) !== null && _a !== void 0 ? _a : true);
    const setHidden = (next) => {
        var _a;
        if (hidden() === next)
            return;
        setHiddenSignal(next);
        (_a = options.onVisibilityChange) === null || _a === void 0 ? void 0 : _a.call(options, !next);
    };
    let plateEl;
    const host = document.createElement('div');
    const dispose = render(() => {
        var _a;
        return (<TopbarPlate modifier={options.modifier} hidden={hidden()} class={(_a = options.class) === null || _a === void 0 ? void 0 : _a.call(options)} ref={(el) => (plateEl = el)}>
      {options.render({ hidden, setHidden })}
    </TopbarPlate>);
    }, host);
    return {
        container: plateEl,
        height: options.height,
        hidden,
        setHidden,
        isVisible: () => !hidden(),
        destroy: () => {
            dispose();
            plateEl === null || plateEl === void 0 ? void 0 : plateEl.remove();
        }
    };
};
