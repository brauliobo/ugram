import { createEffect, mergeProps, on, splitProps } from 'solid-js';
import { i18n } from '@lib/langPack';
import InputField, { InputState } from '@components/inputField';
export const InputFieldTsx = (inProps) => {
    var _a;
    const props = mergeProps({ InputFieldClass: InputField }, inProps);
    const [, options] = splitProps(props, ['class', 'value', 'InputFieldClass', 'errorLabel', 'errorLabelOptions', 'disabled']);
    const obj = new props.InputFieldClass(options);
    (_a = props.instanceRef) === null || _a === void 0 ? void 0 : _a.call(props, obj);
    createEffect(on(() => props.class, (value, prev) => {
        prev && obj.container.classList.remove(prev);
        value && obj.container.classList.add(value);
    }));
    createEffect(on(() => [props.errorLabel, props.errorLabelOptions], ([error, options], prev) => {
        if (!error && !prev)
            return; // Prevent setting error first render
        if (error !== undefined)
            obj.setError(error, options);
        else
            obj.setState(InputState.Neutral);
    }));
    createEffect(on(() => props.value, (value) => {
        if (value !== obj.value && value !== undefined) {
            obj.value = value;
        }
    }));
    createEffect(on(() => [props.label, props.labelOptions], ([value, options]) => {
        var _a;
        if (value !== ((_a = obj.label) === null || _a === void 0 ? void 0 : _a.textContent)) {
            obj.label.replaceChildren(i18n(value, options));
        }
    }));
    createEffect(on(() => props.disabled, (value) => {
        obj.input.toggleAttribute('disabled', !!value);
    }));
    return obj.container;
};
