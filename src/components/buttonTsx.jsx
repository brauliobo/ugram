import { createMemo, createSignal } from 'solid-js';
import { i18n } from '@lib/langPack';
import { IconTsx } from '@components/iconTsx';
import classNames from '@helpers/string/classNames';
import RippleElement from '@components/rippleElement';
const Button = (props = {}) => {
    let disabled, setDisabled;
    if (props.disabled !== undefined) {
        disabled = createMemo(() => props.disabled);
    }
    else {
        [disabled, setDisabled] = createSignal(false);
    }
    return (<RippleElement ref={props.ref} component={props.as || 'button'} class={classNames(props.class, props.primaryFilled && 'btn-primary btn-color-primary', props.primary && 'btn btn-primary primary', props.primaryTransparent && 'btn-primary primary btn-transparent', props.large && 'btn-large', props.onlyMobile && 'only-handhelds')} disabled={disabled()} onClick={props.onClick && setDisabled ? ((e) => {
            try {
                const result = props.onClick(e);
                if (result instanceof Promise) {
                    setDisabled(true);
                    result.finally(() => {
                        setDisabled(false);
                    });
                }
            }
            catch (err) {
                throw err;
            }
        }) : props.onClick} noRipple={props.noRipple} rippleSquare={props.rippleSquare} tabIndex={props.tabIndex} aria-label={props['aria-label']} aria-pressed={props['aria-pressed']} on:keydown={props['on:keydown']}>
      {props.icon && <IconTsx icon={props.icon} class={classNames('button-icon', props.iconClass)}/>}
      {props.text ? i18n(props.text, props.textArgs) : props.children}
      {props.iconAfter && <IconTsx icon={props.iconAfter} class={classNames('button-icon', props.iconClass)}/>}
    </RippleElement>);
};
Button.Corner = (props) => {
    var _a;
    return (<Button {...props} class={classNames('btn-circle', 'btn-corner', 'z-depth-1', props.class)} tabIndex={(_a = props.tabIndex) !== null && _a !== void 0 ? _a : -1}/>);
};
Button.Icon = (props) => {
    var _a;
    return (<Button {...props} class={classNames('btn-icon', props.icon, props.class)} tabIndex={(_a = props.tabIndex) !== null && _a !== void 0 ? _a : -1}/>);
};
export default Button;
