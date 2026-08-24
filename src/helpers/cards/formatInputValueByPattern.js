import formatValueByPattern from '@helpers/cards/formatValueByPattern';
export default function formatInputValueByPattern(options) {
    const { value: originalValue, getPattern, deleting, input } = options;
    const pushRest = !deleting && !!originalValue.length;
    const result = formatValueByPattern(getPattern, originalValue, {
        selectionStart: input ? input.selectionStart : 0,
        selectionEnd: input ? input.selectionEnd : 0
    }, pushRest);
    const { value, selection } = result;
    return {
        value,
        meta: {
            autocorrectComplete: result.autocorrectComplete,
            empty: !value
        },
        selection
    };
}
