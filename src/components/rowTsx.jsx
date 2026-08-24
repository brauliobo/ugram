import { children, createMemo, onCleanup, Show, splitProps, useContext } from 'solid-js';
import classNames from '@helpers/string/classNames';
import { IconTsx } from '@components/iconTsx';
import RippleElement from '@components/rippleElement';
import createComponentContext from '@helpers/solid/createComponentContext';
import createContextMenu from '@helpers/dom/createContextMenu';
import ListenerSetter from '@helpers/listenerSetter';
const { context: RowContext, createValue: createRowValue } = createComponentContext();
const Row = (props) => {
    const value = Object.assign(Object.assign({}, createRowValue()), { get noWrap() {
            return props.noWrap;
        } });
    const { store } = value;
    const isCheckbox = () => !!(store.checkboxField || store.checkboxFieldToggle || store.radioField);
    const isClickable = () => !!(props.clickable || isCheckbox() || props.contextMenu);
    const haveRipple = () => !!(!props.noRipple && isClickable());
    const havePadding = () => !!(props.havePadding ||
        store.icon ||
        store.checkboxField ||
        store.radioField ||
        store.media);
    const resolvedChildren = children(() => (<RowContext.Provider value={value}>
      {props.children}
    </RowContext.Provider>));
    let openContextMenu;
    const ref = createMemo(() => {
        return props.contextMenu ? (container) => {
            var _a;
            const listenerSetter = new ListenerSetter();
            const { open } = createContextMenu(Object.assign(Object.assign({}, props.contextMenu), { listenTo: container, listenerSetter }));
            openContextMenu = open;
            onCleanup(() => {
                openContextMenu = undefined;
                listenerSetter.removeAll();
            });
            // @ts-ignore
            (_a = props.ref) === null || _a === void 0 ? void 0 : _a.call(props, container);
        } : props.ref;
    });
    return (<RippleElement ref={ref()} component={props.as === 'a' ? 'a' : (props.as === 'label' || isCheckbox() ? 'label' : 'div')} role={props.role} tabIndex={props.tabIndex} aria-checked={props['aria-checked']} aria-disabled={props['aria-disabled']} classList={Object.assign(Object.assign({ 'row': true, 'no-subtitle': !store.subtitle, 'no-wrap': value.noWrap, 'row-with-icon': !!store.icon, 'row-with-padding': havePadding(), [`row-clickable hover-${props.color ? props.color + '-' : ''}effect`]: isClickable(), 'is-disabled': props.disabled, 'is-fake-disabled': props.fakeDisabled, 'row-grid': !!store.rightContent, 'with-midtitle': !!store.midtitle }, (props.classList || {})), { [props.class]: !!props.class })} onClick={(typeof (props.clickable) !== 'boolean' && props.clickable) ||
            (props.contextMenu ? openContextMenu : undefined)} aria-label={props['aria-label']} onKeyDown={!props['on:keydown'] && props.tabIndex !== undefined && props.clickable ? (event) => {
            if (event.key !== 'Enter' && event.key !== ' ') {
                return;
            }
            event.preventDefault();
            event.currentTarget.click();
        } : undefined} on:keydown={props['on:keydown']} noRipple={!haveRipple()}>
      {resolvedChildren()}
      {store.title}
      {store.midtitle}
      {store.subtitle}
      {store.icon}
      {store.checkboxField || store.radioField}
      {store.rightContent}
      {store.media}
    </RippleElement>);
};
Row.RowPart = (props) => {
    const resolved = children(() => props.part);
    return (<Show when={resolved()}>
      <div class={classNames('row-' + props.class, useContext(RowContext).noWrap && 'no-wrap')} dir="auto">
        {resolved()}
      </div>
    </Show>);
};
Row.Row = (props) => {
    const part = <Row.RowPart class={classNames(props.class, props.additionalClass)} part={props.left}/>;
    const resolved = children(() => props.right);
    return (<Show when={resolved()} fallback={part}>
      <div class={classNames('row-row', `row-${props.class}-row`)}>
        {part}
        <Row.RowPart class={classNames(props.class, props.additionalClass, props.rightAdditionalClass, `row-${props.class}-right${props.rightSecondary ? ` row-${props.class}-right-secondary` : ''}`)} part={resolved()}/>
      </div>
    </Show>);
};
Row.Title = (props) => {
    const context = useContext(RowContext);
    return context.register('title', (<Row.Row class="title" additionalClass={props.class} left={props.children} right={props.titleRight || context.store.checkboxFieldToggle} rightAdditionalClass={props.titleRightClass} rightSecondary={props.titleRightSecondary}/>));
};
Row.Midtitle = (props) => {
    return useContext(RowContext).register('midtitle', (<Row.Row class="midtitle" left={props.children}/>));
};
Row.Subtitle = (props) => {
    return useContext(RowContext).register('subtitle', (<Row.Row class="subtitle" additionalClass={props.class} left={props.children} right={props.subtitleRight}/>));
};
Row.Icon = (props) => {
    return useContext(RowContext).register('icon', (<IconTsx icon={props.icon} class={classNames('row-icon', props.class)}/>));
};
Row.RightContent = (inProps) => {
    const [props, restProps] = splitProps(inProps, ['class']);
    return useContext(RowContext).register('rightContent', (<div class={classNames('row-right', props.class)} {...restProps}/>));
};
Row.CheckboxField = (props) => {
    return useContext(RowContext).register('checkboxField', props.children);
};
Row.RadioField = (props) => {
    return useContext(RowContext).register('radioField', props.children);
};
Row.CheckboxFieldToggle = (props) => {
    return useContext(RowContext).register('checkboxFieldToggle', props.children);
};
Row.Media = (inProps) => {
    const [props, restProps] = splitProps(inProps, ['children', 'size', 'class']);
    return useContext(RowContext).register('media', (<div class={classNames('row-media', props.size && `row-media-${props.size}`, props.class)} {...restProps}>
      {props.children}
    </div>));
};
export default Row;
