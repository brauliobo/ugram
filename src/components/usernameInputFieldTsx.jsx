import { createEffect, on, splitProps } from 'solid-js';
import { UsernameInputField } from '@components/usernameInputField';
export default function UsernameInputFieldTsx(props) {
    var _a;
    const [, options] = splitProps(props, ['managers', 'instanceRef', 'originalValue']);
    const field = new UsernameInputField(options, props.managers);
    field.setOriginalValue(props.originalValue, true);
    (_a = props.instanceRef) === null || _a === void 0 ? void 0 : _a.call(props, field);
    createEffect(on(() => props.originalValue, (value) => {
        if (value !== field.originalValue) {
            field.setOriginalValue(value, true);
        }
    }));
    return field.container;
}
