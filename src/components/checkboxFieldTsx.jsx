import { createEffect, createSignal, on, untrack } from 'solid-js';
import { subscribeOn } from '@helpers/solid/subscribeOn';
import CheckboxField from '@components/checkboxField';
import { attachClassName } from '@helpers/solid/classname';
export default function CheckboxFieldTsx(props) {
    var _a, _b;
    const [checked, setChecked] = (_a = props.signal) !== null && _a !== void 0 ? _a : createSignal((_b = props.checked) !== null && _b !== void 0 ? _b : false);
    const checkboxField = new CheckboxField({
        text: props.text,
        toggle: props.toggle,
        round: props.round,
        stateKey: props.stateKey,
        checked: checked()
    });
    createEffect(on(checked, () => {
        checkboxField.setValueSilently(checked());
    }, { defer: true }));
    createEffect(on(() => props.checked, (value) => {
        if (value === undefined) {
            return;
        }
        setChecked(value);
    }));
    createEffect(() => {
        checkboxField.toggleDisability(!!props.disabled);
    });
    subscribeOn(checkboxField.input)('change', () => {
        setChecked(checkboxField.input.checked);
        untrack(() => props.onChange(checked()));
    });
    attachClassName(checkboxField.label, () => props.class);
    return checkboxField.label;
}
