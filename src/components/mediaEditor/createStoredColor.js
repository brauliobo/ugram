import { colorPickerSwatches } from '@components/mediaEditor/colorPicker';
import { createStoredValue, Optional } from './createStoredValue';
export function createStoredColor(key, defaultColor) {
    const [savedColor, setSavedColor] = createStoredValue({
        key,
        validate: (value) => {
            if (!(value instanceof Array) ||
                typeof value[0] !== 'number' ||
                typeof value[1] !== 'string' ||
                typeof value[2] !== 'string') {
                return Optional.none();
            }
            return Optional.value(value);
        },
        defaultValue: [colorPickerSwatches.includes(defaultColor) ? 1 : 2, defaultColor, defaultColor]
    });
    function setColor(color) {
        let value;
        if (colorPickerSwatches.includes(color)) {
            value = [1, color, color];
        }
        else {
            value = [2, savedColor()[1], color];
        }
        setSavedColor(value);
    }
    return [
        () => ({
            value: savedColor()[savedColor()[0]],
            previous: savedColor()[1]
        }),
        setColor
    ];
}
