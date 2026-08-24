import fieldSectionStyles from '@/scss/modulePartials/fieldSectionPanel.module.scss';
import styles from '@components/simpleFormField/styles.module.scss';
import { requestRAF } from '@helpers/solid/requestRAF';
import { useMaxLengthError } from '@helpers/solid/useMaxLengthError';
import classNames from '@helpers/string/classNames';
import { batch, createContext, createEffect, createMemo, createSignal, onCleanup, onMount, Show, splitProps, useContext } from 'solid-js';
const Context = createContext();
export const useSimpleFormFieldContext = () => useContext(Context);
const SimpleFormField = (inProps) => {
    const [props, restProps] = splitProps(inProps, [
        'value',
        'onChange',
        'isError',
        'children',
        'onClick',
        'class',
        'classList',
        'clickable',
        'withEndButtonIcon',
        'withStartButtonIcon',
        'withMinHeight',
        'solidBackground',
        'hoverDisabled',
        'isMarkupTooltipHost'
    ]);
    const [input, setInput] = createSignal();
    const [offsetElement, setOffsetElement] = createSignal();
    const { value: forceFocused, useSetter: useSetForceFocused } = useForceState();
    const { value: forceError, useSetter: useSetForceError } = useForceState();
    const contextValue = {
        input,
        setInput,
        offsetElement,
        setOffsetElement,
        value: () => props.value,
        get onChange() {
            return props.onChange;
        },
        forceFocused,
        useSetForceFocused,
        forceError,
        useSetForceError
    };
    return (<Context.Provider value={contextValue}>
      <div class={classNames(styles.Container, props.class)} classList={Object.assign({ [styles.error]: props.isError || forceError(), [styles.clickable]: props.clickable, [styles.withEndButtonIcon]: props.withEndButtonIcon, [styles.withStartButtonIcon]: props.withStartButtonIcon, [styles.fixedHeight]: !props.withMinHeight, [styles.minHeight]: props.withMinHeight, [styles.forceFocused]: forceFocused(), [styles.solidBackground]: props.solidBackground, [styles.hoverEnabled]: !props.hoverDisabled }, props.classList)} onClick={(...args) => {
            var _a, _b;
            (_a = contextValue.input()) === null || _a === void 0 ? void 0 : _a.focus();
            (_b = props.onClick) === null || _b === void 0 ? void 0 : _b.call(props, ...args);
        }} data-markup-tooltip-host={props.isMarkupTooltipHost} {...restProps}>
        <div class={styles.BorderThin}/>
        <div class={styles.BorderThick}/>
        {props.children}
      </div>
    </Context.Provider>);
};
SimpleFormField.Input = (inProps) => {
    const [props, restProps] = splitProps(inProps, ['ref', 'class', 'forceFieldValue']);
    const context = useSimpleFormFieldContext();
    return (<input ref={(el) => batch(() => {
            context.setInput(el);
            context.setOffsetElement(el);
            if (props.ref instanceof Function)
                props.ref(el);
        })} class={classNames(styles.Input, props.class)} value={context.value()} onInput={(e) => {
            context.onChange(e.currentTarget.value);
            if (props.forceFieldValue)
                context.input().value = context.value();
        }} {...restProps}/>);
};
SimpleFormField.InputStub = (props) => {
    const context = useSimpleFormFieldContext();
    return (<div ref={context.setOffsetElement} class={classNames(styles.InputStub, props.class)}>
      {props.children}
    </div>);
};
SimpleFormField.Label = (props) => {
    const context = useSimpleFormFieldContext();
    const [offset, setOffset] = createSignal(0);
    const [noTransition, setNoTransition] = createSignal(true);
    onMount(() => {
        if (props.forceOffset || !context.offsetElement())
            return;
        const parentElement = context.offsetElement().parentElement;
        if (!parentElement)
            return;
        const rect = parentElement.getBoundingClientRect();
        const inputRect = context.offsetElement().getBoundingClientRect();
        setOffset(inputRect.left - rect.left);
    });
    onMount(() => {
        requestRAF(() => {
            setNoTransition(false);
        });
    });
    return (<div class={styles.Label} classList={{
            [styles.active]: props.active || !!context.value(),
            [styles.noTransition]: noTransition()
        }} style={{
            '--offset': `${props.forceOffset || offset()}px`
        }}>
      {props.children}
      <Show when={props.maxLength}>
        <LabelMaxLength maxLength={props.maxLength}/>
      </Show>
    </div>);
};
const LabelMaxLength = (props) => {
    const context = useSimpleFormFieldContext();
    const { shouldShowLengthLeft, lengthLeft, hasError } = useMaxLengthError(context.value, () => props.maxLength);
    const setForceError = context.useSetForceError();
    createEffect(() => {
        setForceError(hasError());
    });
    return (<Show when={shouldShowLengthLeft()}>
      {' '}({lengthLeft()})
    </Show>);
};
SimpleFormField.SideContent = (inProps) => {
    const [props, restProps] = splitProps(inProps, ['class', 'first', 'last', 'withFixedIcon', 'classList', 'children']);
    return (<div class={classNames(styles.SideContent, props.class)} classList={Object.assign({ [styles.first]: props.first, [styles.last]: props.last, [styles.withFixedIcon]: props.withFixedIcon }, props.classList)} {...restProps}>
      {props.children}
    </div>);
};
SimpleFormField.WithLengthCounter = (inProps) => {
    const [props, restProps] = splitProps(inProps, ['class', 'showLengthLeft', 'lengthLeft', 'children']);
    return (<SimpleFormField.SideContent class={classNames(styles.withLimit, props.class)} {...restProps}>
      {props.children}
      <Show when={props.showLengthLeft}>
        <div class={styles.lengthLeft}>
          {props.lengthLeft}
        </div>
      </Show>
    </SimpleFormField.SideContent>);
};
SimpleFormField.WithAutoLengthCounter = (inProps) => {
    const [props, restProps] = splitProps(inProps, ['maxLength']);
    const context = useSimpleFormFieldContext();
    const { shouldShowLengthLeft, lengthLeft, hasError } = useMaxLengthError(context.value, () => props.maxLength);
    const setForceError = context.useSetForceError();
    createEffect(() => {
        setForceError(hasError());
    });
    return (<SimpleFormField.WithLengthCounter showLengthLeft={shouldShowLengthLeft()} lengthLeft={lengthLeft()} {...restProps}/>);
};
SimpleFormField.Section = (inProps) => {
    const [props, restProps] = splitProps(inProps, ['class']);
    return (<div class={classNames(fieldSectionStyles.fieldSectionPanel, props.class)} {...restProps}/>);
};
SimpleFormField.Caption = (inProps) => {
    const [props, restProps] = splitProps(inProps, ['class']);
    return (<div class={classNames(fieldSectionStyles.fieldSectionCaption, props.class)} {...restProps}/>);
};
/**
 * Aggregates a boolean state across multiple independent consumers.
 *
 * Each consumer obtains its own setter via `useSetter()`. The aggregated
 * `value` is `true` whenever at least one consumer has set its flag to `true`.
 * The setter is automatically reset on cleanup of the calling owner.
 */
export const useForceState = () => {
    const [refs, setRefs] = createSignal([]);
    const value = createMemo(() => refs().length > 0);
    const useSetter = () => {
        const ref = {};
        const setter = (active) => setRefs(refs => {
            const filtered = refs.filter((other) => other !== ref);
            return active ? [...filtered, ref] : filtered;
        });
        onCleanup(() => {
            setter(false);
        });
        return setter;
    };
    return { value, useSetter };
};
export default SimpleFormField;
