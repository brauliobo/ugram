import { createStore } from 'solid-js/store';
const keys = ['_'];
keys.forEach((key) => {
    const [state, setState] = createStore({
        array: []
    });
    const makeItem = (value) => {
        return {
            [key]: value
        };
    };
    test('first insert', () => {
        setState('array', (arr) => [...arr, makeItem('a')]);
        expect(state.array[0][key]).toBe('a');
    });
    test('modification', () => {
        setState('array', 0, makeItem('b'));
        expect(state.array[0][key]).toBe('b');
    });
});
